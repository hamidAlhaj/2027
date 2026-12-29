import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // Settings are per-user and are created automatically on registration or
  // first access. For existing databases, ensure every existing user has one.
  const users = await prisma.user.findMany({
    where: { email: { not: "legacy-owner@bootstrap.invalid" } },
    select: { id: true },
  });

  for (const user of users) {
    await prisma.setting.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        theme: "light",
        year: 2027,
      },
    });
  }

  console.log(
    users.length === 0
      ? "Database seed completed. No registered users yet; register in the app or run db:bootstrap-owner."
      : `Database seed completed for ${users.length} user(s).`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    throw error;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
