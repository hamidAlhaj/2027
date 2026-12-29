import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request = require("supertest");

import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { createTestPrisma, resetTestDatabase } from "./test-utils";

interface AuthUserBody {
  id: string;
  email: string;
  createdAt: string;
}

interface MobileSession {
  user: AuthUserBody;
  accessToken: string;
  refreshToken: string;
}

function firstSetCookie(response: request.Response): string {
  const header = response.headers["set-cookie"] as unknown;
  const cookies = Array.isArray(header)
    ? header
    : typeof header === "string"
      ? [header]
      : [];
  const refreshCookie = cookies.find((cookie: string) =>
    cookie.startsWith("planner_refresh="),
  );

  if (!refreshCookie) {
    throw new Error("Expected planner_refresh cookie");
  }

  return refreshCookie;
}

function cookiePair(response: request.Response): string {
  return firstSetCookie(response).split(";")[0];
}

describe("Authentication and user isolation (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const password = "Str0ngPass!2027";

  beforeAll(async () => {
    prisma = createTestPrisma();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect().catch(() => undefined);
  });

  async function registerMobile(
    email: string,
    userPassword = password,
  ): Promise<MobileSession> {
    const response = await request(app.getHttpServer())
      .post("/api/auth/register")
      .set("X-Client-Platform", "mobile")
      .send({ email, password: userPassword })
      .expect(201);

    return response.body as MobileSession;
  }

  it("supports web cookie sessions, hashed passwords, rotation and logout", async () => {
    const registerResponse = await request(app.getHttpServer())
      .post("/api/auth/register")
      .send({ email: "  Owner@Example.COM ", password })
      .expect(201);

    const registerBody = registerResponse.body as {
      user: AuthUserBody;
      accessToken: string;
      refreshToken?: string;
    };

    expect(registerBody.user.email).toBe("owner@example.com");
    expect(typeof registerBody.accessToken).toBe("string");
    expect(registerBody.refreshToken).toBeUndefined();

    const firstCookieHeader = firstSetCookie(registerResponse);
    expect(firstCookieHeader).toContain("HttpOnly");
    expect(firstCookieHeader).toContain("Path=/api/auth");
    const cookie1 = cookiePair(registerResponse);

    const storedUser = await prisma.user.findUniqueOrThrow({
      where: { email: "owner@example.com" },
    });
    expect(storedUser.passwordHash.startsWith("scrypt$")).toBe(true);
    expect(storedUser.passwordHash).not.toContain(password);

    const storedTokens = await prisma.refreshToken.findMany({
      where: { userId: storedUser.id },
    });
    expect(storedTokens).toHaveLength(1);
    expect(storedTokens[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(storedTokens[0].tokenHash).not.toContain(
      decodeURIComponent(cookie1.split("=")[1]),
    );

    await request(app.getHttpServer())
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${registerBody.accessToken}`)
      .expect(200)
      .expect((response) => {
        expect(response.body.email).toBe("owner@example.com");
      });

    await request(app.getHttpServer()).get("/api/goals").expect(401);
    await request(app.getHttpServer())
      .get("/api/goals")
      .set("Authorization", `Bearer ${registerBody.accessToken}`)
      .expect(200)
      .expect([]);

    await request(app.getHttpServer())
      .post("/api/auth/register")
      .send({ email: "OWNER@example.com", password })
      .expect(409);

    await request(app.getHttpServer())
      .post("/api/auth/register")
      .send({ email: "not-an-email", password: "short" })
      .expect(400);

    await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ email: "owner@example.com", password: "WrongPassword!123" })
      .expect(401);

    const loginResponse = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ email: " OWNER@example.com ", password })
      .expect(200);
    const loginBody = loginResponse.body as {
      user: AuthUserBody;
      accessToken: string;
      refreshToken?: string;
    };
    expect(loginBody.user.email).toBe("owner@example.com");
    expect(loginBody.refreshToken).toBeUndefined();
    const cookie2 = cookiePair(loginResponse);

    const refreshResponse = await request(app.getHttpServer())
      .post("/api/auth/refresh")
      .set("Cookie", cookie2)
      .send({})
      .expect(200);
    const refreshedBody = refreshResponse.body as {
      user: AuthUserBody;
      accessToken: string;
      refreshToken?: string;
    };
    expect(refreshedBody.user.email).toBe("owner@example.com");
    expect(refreshedBody.accessToken).toBeTruthy();
    expect(refreshedBody.refreshToken).toBeUndefined();
    const cookie3 = cookiePair(refreshResponse);
    expect(cookie3).not.toBe(cookie2);

    await request(app.getHttpServer())
      .post("/api/auth/logout")
      .set("Cookie", cookie3)
      .send({})
      .expect(200)
      .expect({ success: true });

    await request(app.getHttpServer())
      .post("/api/auth/refresh")
      .set("Cookie", cookie3)
      .send({})
      .expect(401);
  });

  it("supports mobile refresh tokens in the body with rotation and reuse detection", async () => {
    const session = await registerMobile("mobile@example.com");
    expect(session.refreshToken).toBeTruthy();

    const refreshResponse = await request(app.getHttpServer())
      .post("/api/auth/refresh")
      .set("X-Client-Platform", "mobile")
      .send({ refreshToken: session.refreshToken })
      .expect(200);

    const rotated = refreshResponse.body as MobileSession;
    expect(rotated.refreshToken).toBeTruthy();
    expect(rotated.refreshToken).not.toBe(session.refreshToken);
    expect(rotated.accessToken).toBeTruthy();

    await request(app.getHttpServer())
      .post("/api/auth/logout")
      .set("X-Client-Platform", "mobile")
      .send({ refreshToken: rotated.refreshToken })
      .expect(200)
      .expect({ success: true });

    await request(app.getHttpServer())
      .post("/api/auth/refresh")
      .set("X-Client-Platform", "mobile")
      .send({ refreshToken: rotated.refreshToken })
      .expect(401);

    const loginResponse = await request(app.getHttpServer())
      .post("/api/auth/login")
      .set("X-Client-Platform", "mobile")
      .send({ email: "mobile@example.com", password })
      .expect(200);
    const loginSession = loginResponse.body as MobileSession;
    expect(loginSession.refreshToken).toBeTruthy();

    const secondRotation = await request(app.getHttpServer())
      .post("/api/auth/refresh")
      .set("X-Client-Platform", "mobile")
      .send({ refreshToken: loginSession.refreshToken })
      .expect(200);
    const secondSession = secondRotation.body as MobileSession;

    // Replaying the already-rotated token is rejected and revokes descendants.
    await request(app.getHttpServer())
      .post("/api/auth/refresh")
      .set("X-Client-Platform", "mobile")
      .send({ refreshToken: loginSession.refreshToken })
      .expect(401);

    await request(app.getHttpServer())
      .post("/api/auth/refresh")
      .set("X-Client-Platform", "mobile")
      .send({ refreshToken: secondSession.refreshToken })
      .expect(401);
  });

  it("isolates goals, milestones, tasks, subtasks, time, schedules, recurring tasks, settings and active timers between users", async () => {
    const alice = await registerMobile("alice@example.com");
    const bob = await registerMobile("bob@example.com");
    const aliceAuth = { Authorization: `Bearer ${alice.accessToken}` };
    const bobAuth = { Authorization: `Bearer ${bob.accessToken}` };
    const server = app.getHttpServer();

    const goalA = await request(server)
      .post("/api/goals")
      .set(aliceAuth)
      .send({ title: "Alice goal", targetMinutes: 60 })
      .expect(201);
    const milestoneA = await request(server)
      .post(`/api/goals/${goalA.body.id}/milestones`)
      .set(aliceAuth)
      .send({ title: "Alice milestone" })
      .expect(201);
    const taskA = await request(server)
      .post("/api/tasks")
      .set(aliceAuth)
      .send({
        title: "Alice task",
        goalId: goalA.body.id,
        milestoneId: milestoneA.body.id,
      })
      .expect(201);
    const subtaskA = await request(server)
      .post("/api/tasks")
      .set(aliceAuth)
      .send({ title: "Alice subtask", parentId: taskA.body.id })
      .expect(201);
    const completedEntryA = await request(server)
      .post("/api/time-entries")
      .set(aliceAuth)
      .send({
        startAt: "2027-01-10T09:00:00.000Z",
        endAt: "2027-01-10T10:00:00.000Z",
        taskId: taskA.body.id,
        note: "Alice tracked time",
      })
      .expect(201);
    const activeEntryA = await request(server)
      .post("/api/time-entries")
      .set(aliceAuth)
      .send({ startAt: new Date().toISOString() })
      .expect(201);
    const scheduleA = await request(server)
      .post("/api/schedules")
      .set(aliceAuth)
      .send({
        title: "Alice schedule",
        startAt: "2027-02-01T09:00:00.000Z",
        endAt: "2027-02-01T10:00:00.000Z",
        taskId: taskA.body.id,
      })
      .expect(201);
    const recurringA = await request(server)
      .post("/api/recurring-tasks")
      .set(aliceAuth)
      .send({
        title: "Alice recurring",
        frequency: "DAILY",
        startDate: "2027-03-01T00:00:00.000Z",
        endDate: "2027-03-02T00:00:00.000Z",
      })
      .expect(201);
    await request(server)
      .post(`/api/recurring-tasks/${recurringA.body.id}/generate`)
      .query({ from: "2027-03-01", to: "2027-03-02" })
      .set(aliceAuth)
      .expect(201)
      .expect((response) => expect(response.body.created).toBe(2));
    await request(server)
      .patch("/api/settings")
      .set(aliceAuth)
      .send({ theme: "dark" })
      .expect(200)
      .expect((response) => expect(response.body.theme).toBe("dark"));

    const goalDetailA = await request(server)
      .get(`/api/goals/${goalA.body.id}`)
      .set(aliceAuth)
      .expect(200);
    expect(goalDetailA.body.loggedMinutes).toBe(60);

    // Bob sees none of Alice's records in any list or dashboard.
    await request(server).get("/api/goals").set(bobAuth).expect(200).expect([]);
    await request(server).get("/api/tasks").set(bobAuth).expect(200).expect([]);
    await request(server)
      .get("/api/time-entries")
      .set(bobAuth)
      .expect(200)
      .expect([]);
    await request(server)
      .get("/api/schedules")
      .set(bobAuth)
      .expect(200)
      .expect([]);
    await request(server)
      .get("/api/recurring-tasks")
      .set(bobAuth)
      .expect(200)
      .expect([]);
    await request(server)
      .get("/api/calendar")
      .query({ from: "2027-01-01", to: "2027-12-31" })
      .set(bobAuth)
      .expect(200)
      .expect([]);

    const bobDashboard = await request(server)
      .get("/api/dashboard")
      .set(bobAuth)
      .expect(200);
    expect(bobDashboard.body.overview.totalGoals).toBe(0);
    expect(bobDashboard.body.overview.totalTasks).toBe(0);
    expect(bobDashboard.body.timeTracking.totalMinutes).toBe(0);
    expect(bobDashboard.body.timeTracking.activeEntry).toBeNull();

    const bobSettings = await request(server)
      .get("/api/settings")
      .set(bobAuth)
      .expect(200);
    expect(bobSettings.body.theme).toBe("light");
    expect(bobSettings.body.year).toBe(2027);

    // Direct access, mutation and deletion by ID are rejected with 404.
    for (const path of [
      `/api/goals/${goalA.body.id}`,
      `/api/milestones/${milestoneA.body.id}`,
      `/api/tasks/${taskA.body.id}`,
      `/api/time-entries/${completedEntryA.body.id}`,
      `/api/schedules/${scheduleA.body.id}`,
      `/api/recurring-tasks/${recurringA.body.id}`,
      `/api/goals/${goalA.body.id}/milestones`,
    ]) {
      await request(server).get(path).set(bobAuth).expect(404);
    }

    await request(server)
      .patch(`/api/goals/${goalA.body.id}`)
      .set(bobAuth)
      .send({ title: "Hijacked goal" })
      .expect(404);
    await request(server)
      .patch(`/api/milestones/${milestoneA.body.id}`)
      .set(bobAuth)
      .send({ title: "Hijacked milestone" })
      .expect(404);
    await request(server)
      .patch(`/api/tasks/${subtaskA.body.id}`)
      .set(bobAuth)
      .send({ status: "DONE" })
      .expect(404);
    await request(server)
      .delete(`/api/tasks/${taskA.body.id}`)
      .set(bobAuth)
      .expect(404);
    await request(server)
      .delete(`/api/goals/${goalA.body.id}`)
      .set(bobAuth)
      .expect(404);
    await request(server)
      .patch(`/api/time-entries/${activeEntryA.body.id}`)
      .set(bobAuth)
      .send({ note: "Hijacked" })
      .expect(404);
    await request(server)
      .delete(`/api/schedules/${scheduleA.body.id}`)
      .set(bobAuth)
      .expect(404);
    await request(server)
      .patch(`/api/recurring-tasks/${recurringA.body.id}`)
      .set(bobAuth)
      .send({ title: "Hijacked recurring" })
      .expect(404);
    await request(server)
      .delete(`/api/recurring-tasks/${recurringA.body.id}`)
      .set(bobAuth)
      .expect(404);
    await request(server)
      .post(`/api/recurring-tasks/${recurringA.body.id}/generate`)
      .query({ from: "2027-03-01", to: "2027-03-02" })
      .set(bobAuth)
      .expect(404);
    await request(server)
      .patch(`/api/goals/${goalA.body.id}/milestones/reorder`)
      .set(bobAuth)
      .send({ milestoneIds: [milestoneA.body.id] })
      .expect(404);
    await request(server)
      .patch("/api/tasks/reorder")
      .set(bobAuth)
      .send({ status: "TODO", taskIds: [taskA.body.id] })
      .expect(400);

    // Bob cannot link his records to Alice's entities.
    await request(server)
      .post(`/api/goals/${goalA.body.id}/milestones`)
      .set(bobAuth)
      .send({ title: "Cross-user milestone" })
      .expect(404);
    await request(server)
      .post("/api/tasks")
      .set(bobAuth)
      .send({ title: "Cross-user linked task", goalId: goalA.body.id })
      .expect(404);
    await request(server)
      .post("/api/tasks")
      .set(bobAuth)
      .send({ title: "Cross-user milestone task", milestoneId: milestoneA.body.id })
      .expect(404);
    await request(server)
      .post("/api/tasks")
      .set(bobAuth)
      .send({ title: "Cross-user parent task", parentId: taskA.body.id })
      .expect(404);
    await request(server)
      .post("/api/time-entries")
      .set(bobAuth)
      .send({
        startAt: "2027-01-10T09:00:00.000Z",
        endAt: "2027-01-10T10:00:00.000Z",
        taskId: taskA.body.id,
      })
      .expect(404);
    await request(server)
      .post("/api/schedules")
      .set(bobAuth)
      .send({
        title: "Cross-user schedule",
        startAt: "2027-02-02T09:00:00.000Z",
        endAt: "2027-02-02T10:00:00.000Z",
        taskId: taskA.body.id,
      })
      .expect(404);

    // Active timers are per-user: Bob can run his own timer while Alice's runs.
    const activeEntryB = await request(server)
      .post("/api/time-entries")
      .set(bobAuth)
      .send({ startAt: new Date().toISOString() })
      .expect(201);
    await request(server)
      .post("/api/time-entries")
      .set(bobAuth)
      .send({ startAt: new Date().toISOString() })
      .expect(400);

    // Settings are independent.
    await request(server)
      .patch("/api/settings")
      .set(bobAuth)
      .send({ year: 2028 })
      .expect(200)
      .expect((response) => expect(response.body.year).toBe(2028));
    const aliceSettings = await request(server)
      .get("/api/settings")
      .set(aliceAuth)
      .expect(200);
    expect(aliceSettings.body.theme).toBe("dark");
    expect(aliceSettings.body.year).toBe(2027);

    // Alice's data is untouched by Bob's attempts.
    const aliceGoals = await request(server)
      .get("/api/goals")
      .set(aliceAuth)
      .expect(200);
    expect(aliceGoals.body).toHaveLength(1);
    expect(aliceGoals.body[0].title).toBe("Alice goal");

    const aliceEntries = await request(server)
      .get("/api/time-entries")
      .set(aliceAuth)
      .expect(200);
    expect(
      aliceEntries.body.filter((entry: { endAt: string | null }) => entry.endAt === null),
    ).toHaveLength(1);
    expect(
      aliceEntries.body.some((entry: { id: string }) => entry.id === activeEntryA.body.id),
    ).toBe(true);

    const bobEntries = await request(server)
      .get("/api/time-entries")
      .set(bobAuth)
      .expect(200);
    expect(bobEntries.body).toHaveLength(1);
    expect(bobEntries.body[0].id).toBe(activeEntryB.body.id);

    const aliceTasks = await request(server)
      .get("/api/tasks")
      .set(aliceAuth)
      .expect(200);
    expect(aliceTasks.body.length).toBeGreaterThanOrEqual(3);
    expect(
      aliceTasks.body.some(
        (task: { id: string; title: string }) =>
          task.id === taskA.body.id && task.title === "Alice task",
      ),
    ).toBe(true);
  });
});
