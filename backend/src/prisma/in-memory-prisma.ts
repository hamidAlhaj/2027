import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";

type ModelName =
  | "user"
  | "refreshToken"
  | "goal"
  | "milestone"
  | "recurringTask"
  | "task"
  | "timeEntry"
  | "schedule"
  | "setting";

type RecordRow = Record<string, any>;

const MODEL_NAMES: ModelName[] = [
  "user",
  "refreshToken",
  "goal",
  "milestone",
  "recurringTask",
  "task",
  "timeEntry",
  "schedule",
  "setting",
];

function generateId(): string {
  return `c${Date.now().toString(36)}${randomBytes(8).toString("hex")}`;
}

function cloneValue<T>(value: T): T {
  if (value instanceof Date) {
    return new Date(value.getTime()) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = cloneValue(v);
    }
    return out as T;
  }
  return value;
}

function createUniqueError(target: string[]): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(
    `Unique constraint failed on the fields: (${target.join(",")})`,
    {
      code: "P2002",
      clientVersion: "6.19.1",
      meta: { target },
    },
  );
}

function createNotFoundError(model: string): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(
    `An operation failed because it depends on one or more records that were required but not found (${model}).`,
    {
      code: "P2025",
      clientVersion: "6.19.1",
    },
  );
}

function toComparable(value: unknown): number | string | boolean | null {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") {
    return value;
  }
  return String(value);
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof Date && typeof b === "string") return a.getTime() === new Date(b).getTime();
  if (typeof a === "string" && b instanceof Date) return new Date(a).getTime() === b.getTime();
  return false;
}

function normalizeDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return new Date(value.getTime());
  return new Date(String(value));
}

export class InMemoryPrismaClient {
  private readonly tables: Record<ModelName, RecordRow[]> = {
    user: [],
    refreshToken: [],
    goal: [],
    milestone: [],
    recurringTask: [],
    task: [],
    timeEntry: [],
    schedule: [],
    setting: [],
  };

  user = this.createDelegate("user");
  refreshToken = this.createDelegate("refreshToken");
  goal = this.createDelegate("goal");
  milestone = this.createDelegate("milestone");
  recurringTask = this.createDelegate("recurringTask");
  task = this.createDelegate("task");
  timeEntry = this.createDelegate("timeEntry");
  schedule = this.createDelegate("schedule");
  setting = this.createDelegate("setting");

  async $connect(): Promise<void> {}
  async $disconnect(): Promise<void> {}

  async $queryRaw(_strings: TemplateStringsArray, ..._values: unknown[]): Promise<unknown[]> {
    return [{ "?column?": 1 }];
  }

  async $executeRaw(_strings: TemplateStringsArray, ..._values: unknown[]): Promise<number> {
    return 0;
  }

  async $transaction<T>(input: Promise<unknown>[] | ((tx: any) => Promise<T>)): Promise<any> {
    if (Array.isArray(input)) {
      return Promise.all(input);
    }
    return input(this);
  }

  private getDefaults(model: ModelName): RecordRow {
    const now = new Date();
    switch (model) {
      case "user":
        return { id: generateId(), createdAt: now, updatedAt: now };
      case "refreshToken":
        return { id: generateId(), revokedAt: null, createdAt: now };
      case "goal":
        return {
          id: generateId(),
          description: null,
          status: "NOT_STARTED",
          startDate: null,
          targetDate: null,
          targetMinutes: null,
          createdAt: now,
          updatedAt: now,
        };
      case "milestone":
        return {
          id: generateId(),
          description: null,
          dueDate: null,
          isCompleted: false,
          sortOrder: 0,
          createdAt: now,
          updatedAt: now,
        };
      case "recurringTask":
        return {
          id: generateId(),
          description: null,
          priority: "MEDIUM",
          interval: 1,
          weekdays: [],
          endDate: null,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        };
      case "task":
        return {
          id: generateId(),
          description: null,
          status: "TODO",
          priority: "MEDIUM",
          dueDate: null,
          estimatedMinutes: null,
          sortOrder: 0,
          goalId: null,
          milestoneId: null,
          parentId: null,
          recurringTaskId: null,
          occurrenceDate: null,
          completedAt: null,
          createdAt: now,
          updatedAt: now,
        };
      case "timeEntry":
        return {
          id: generateId(),
          goalId: null,
          taskId: null,
          endAt: null,
          durationMinutes: null,
          source: "MANUAL",
          activityDate: null,
          clientSessionId: null,
          note: null,
          createdAt: now,
          updatedAt: now,
        };
      case "schedule":
        return {
          id: generateId(),
          description: null,
          status: "PLANNED",
          taskId: null,
          createdAt: now,
          updatedAt: now,
        };
      case "setting":
        return {
          id: generateId(),
          theme: "light",
          language: "en",
          year: 2027,
          createdAt: now,
          updatedAt: now,
        };
    }
  }

  private getDateFields(model: ModelName): Set<string> {
    switch (model) {
      case "user":
        return new Set(["createdAt", "updatedAt"]);
      case "refreshToken":
        return new Set(["expiresAt", "revokedAt", "createdAt"]);
      case "goal":
        return new Set(["startDate", "targetDate", "createdAt", "updatedAt"]);
      case "milestone":
        return new Set(["dueDate", "createdAt", "updatedAt"]);
      case "recurringTask":
        return new Set(["startDate", "endDate", "createdAt", "updatedAt"]);
      case "task":
        return new Set(["dueDate", "occurrenceDate", "completedAt", "createdAt", "updatedAt"]);
      case "timeEntry":
        return new Set(["startAt", "endAt", "activityDate", "createdAt", "updatedAt"]);
      case "schedule":
        return new Set(["startAt", "endAt", "createdAt", "updatedAt"]);
      case "setting":
        return new Set(["createdAt", "updatedAt"]);
    }
  }

  private checkUniqueConstraints(model: ModelName, row: RecordRow, ignoreId?: string): void {
    const table = this.tables[model];
    for (const existing of table) {
      if (ignoreId && existing.id === ignoreId) continue;

      if (existing.id === row.id) {
        throw createUniqueError(["id"]);
      }
      if (model === "user" && existing.email === row.email) {
        throw createUniqueError(["email"]);
      }
      if (model === "refreshToken" && existing.tokenHash === row.tokenHash) {
        throw createUniqueError(["tokenHash"]);
      }
      if (model === "setting" && existing.userId === row.userId) {
        throw createUniqueError(["userId"]);
      }
      if (
        model === "task" &&
        row.recurringTaskId !== null &&
        row.occurrenceDate !== null &&
        existing.recurringTaskId === row.recurringTaskId &&
        sameValue(existing.occurrenceDate, row.occurrenceDate)
      ) {
        throw createUniqueError(["recurringTaskId", "occurrenceDate"]);
      }
      if (
        model === "timeEntry" &&
        row.clientSessionId !== null &&
        existing.userId === row.userId &&
        existing.clientSessionId === row.clientSessionId
      ) {
        throw createUniqueError(["userId", "clientSessionId"]);
      }
      // Enforce single active timer per user (partial unique index in Postgres).
      if (
        model === "timeEntry" &&
        row.endAt === null &&
        existing.userId === row.userId &&
        existing.endAt === null
      ) {
        throw createUniqueError(["userId"]);
      }
    }
  }

  private getRelationRow(model: ModelName, row: RecordRow, field: string): RecordRow | null {
    switch (model) {
      case "refreshToken":
        if (field === "user") return this.tables.user.find((r) => r.id === row.userId) ?? null;
        break;
      case "goal":
        if (field === "user") return this.tables.user.find((r) => r.id === row.userId) ?? null;
        break;
      case "milestone":
        if (field === "user") return this.tables.user.find((r) => r.id === row.userId) ?? null;
        if (field === "goal") return this.tables.goal.find((r) => r.id === row.goalId) ?? null;
        break;
      case "recurringTask":
        if (field === "user") return this.tables.user.find((r) => r.id === row.userId) ?? null;
        break;
      case "task":
        if (field === "user") return this.tables.user.find((r) => r.id === row.userId) ?? null;
        if (field === "goal") return row.goalId ? this.tables.goal.find((r) => r.id === row.goalId) ?? null : null;
        if (field === "milestone") return row.milestoneId ? this.tables.milestone.find((r) => r.id === row.milestoneId) ?? null : null;
        if (field === "parent") return row.parentId ? this.tables.task.find((r) => r.id === row.parentId) ?? null : null;
        if (field === "recurringTask") return row.recurringTaskId ? this.tables.recurringTask.find((r) => r.id === row.recurringTaskId) ?? null : null;
        break;
      case "timeEntry":
        if (field === "user") return this.tables.user.find((r) => r.id === row.userId) ?? null;
        if (field === "goal") return row.goalId ? this.tables.goal.find((r) => r.id === row.goalId) ?? null : null;
        if (field === "task") return row.taskId ? this.tables.task.find((r) => r.id === row.taskId) ?? null : null;
        break;
      case "schedule":
        if (field === "user") return this.tables.user.find((r) => r.id === row.userId) ?? null;
        if (field === "task") return row.taskId ? this.tables.task.find((r) => r.id === row.taskId) ?? null : null;
        break;
      case "setting":
        if (field === "user") return this.tables.user.find((r) => r.id === row.userId) ?? null;
        break;
    }
    return null;
  }

  private getRelationTargetModel(model: ModelName, field: string): { target: ModelName; isList: boolean } | null {
    const map: Record<ModelName, Record<string, { target: ModelName; isList: boolean }>> = {
      user: {
        refreshTokens: { target: "refreshToken", isList: true },
        goals: { target: "goal", isList: true },
        milestones: { target: "milestone", isList: true },
        recurringTasks: { target: "recurringTask", isList: true },
        tasks: { target: "task", isList: true },
        timeEntries: { target: "timeEntry", isList: true },
        schedules: { target: "schedule", isList: true },
        setting: { target: "setting", isList: false },
      },
      refreshToken: { user: { target: "user", isList: false } },
      goal: {
        user: { target: "user", isList: false },
        milestones: { target: "milestone", isList: true },
        tasks: { target: "task", isList: true },
        timeEntries: { target: "timeEntry", isList: true },
      },
      milestone: {
        user: { target: "user", isList: false },
        goal: { target: "goal", isList: false },
        tasks: { target: "task", isList: true },
      },
      recurringTask: {
        user: { target: "user", isList: false },
        tasks: { target: "task", isList: true },
      },
      task: {
        user: { target: "user", isList: false },
        goal: { target: "goal", isList: false },
        milestone: { target: "milestone", isList: false },
        parent: { target: "task", isList: false },
        subtasks: { target: "task", isList: true },
        recurringTask: { target: "recurringTask", isList: false },
        timeEntries: { target: "timeEntry", isList: true },
        schedules: { target: "schedule", isList: true },
      },
      timeEntry: {
        user: { target: "user", isList: false },
        goal: { target: "goal", isList: false },
        task: { target: "task", isList: false },
      },
      schedule: {
        user: { target: "user", isList: false },
        task: { target: "task", isList: false },
      },
      setting: {
        user: { target: "user", isList: false },
      },
    };
    return map[model][field] ?? null;
  }

  private getRelationRows(model: ModelName, row: RecordRow, field: string): RecordRow[] {
    switch (model) {
      case "user":
        if (field === "refreshTokens") return this.tables.refreshToken.filter((r) => r.userId === row.id);
        if (field === "goals") return this.tables.goal.filter((r) => r.userId === row.id);
        if (field === "milestones") return this.tables.milestone.filter((r) => r.userId === row.id);
        if (field === "recurringTasks") return this.tables.recurringTask.filter((r) => r.userId === row.id);
        if (field === "tasks") return this.tables.task.filter((r) => r.userId === row.id);
        if (field === "timeEntries") return this.tables.timeEntry.filter((r) => r.userId === row.id);
        if (field === "schedules") return this.tables.schedule.filter((r) => r.userId === row.id);
        break;
      case "goal":
        if (field === "milestones") return this.tables.milestone.filter((r) => r.goalId === row.id);
        if (field === "tasks") return this.tables.task.filter((r) => r.goalId === row.id);
        if (field === "timeEntries") return this.tables.timeEntry.filter((r) => r.goalId === row.id);
        break;
      case "milestone":
        if (field === "tasks") return this.tables.task.filter((r) => r.milestoneId === row.id);
        break;
      case "recurringTask":
        if (field === "tasks") return this.tables.task.filter((r) => r.recurringTaskId === row.id);
        break;
      case "task":
        if (field === "subtasks") return this.tables.task.filter((r) => r.parentId === row.id);
        if (field === "timeEntries") return this.tables.timeEntry.filter((r) => r.taskId === row.id);
        if (field === "schedules") return this.tables.schedule.filter((r) => r.taskId === row.id);
        break;
    }
    return [];
  }

  private matchesWhere(model: ModelName, row: RecordRow, where?: Record<string, any>): boolean {
    if (!where) return true;

    for (const [key, condition] of Object.entries(where)) {
      if (condition === undefined) continue;

      if (key === "AND") {
        const list = Array.isArray(condition) ? condition : [condition];
        if (!list.every((clause) => this.matchesWhere(model, row, clause))) return false;
        continue;
      }
      if (key === "OR") {
        const list = Array.isArray(condition) ? condition : [condition];
        if (!list.some((clause) => this.matchesWhere(model, row, clause))) return false;
        continue;
      }
      if (key === "NOT") {
        const list = Array.isArray(condition) ? condition : [condition];
        if (list.some((clause) => this.matchesWhere(model, row, clause))) return false;
        continue;
      }

      // Compound unique keys in Prisma where clauses.
      if (key === "recurringTaskId_occurrenceDate" && condition && typeof condition === "object") {
        if (!this.matchesWhere(model, row, condition)) return false;
        continue;
      }
      if (key === "userId_clientSessionId" && condition && typeof condition === "object") {
        if (!this.matchesWhere(model, row, condition)) return false;
        continue;
      }

      const relMeta = this.getRelationTargetModel(model, key);
      if (relMeta && !relMeta.isList) {
        const related =
          model === "user" && key === "setting"
            ? this.tables.setting.find((r) => r.userId === row.id) ?? null
            : this.getRelationRow(model, row, key);

        if (condition === null) {
          if (related !== null) return false;
        } else if (typeof condition === "object") {
          if (condition.is === null) {
            if (related !== null) return false;
          } else if (condition.is) {
            if (!related || !this.matchesWhere(relMeta.target, related, condition.is)) return false;
          } else if (condition.isNot) {
            if (related && this.matchesWhere(relMeta.target, related, condition.isNot)) return false;
          } else {
            if (!related || !this.matchesWhere(relMeta.target, related, condition)) return false;
          }
        }
        continue;
      }

      if (relMeta && relMeta.isList && condition && typeof condition === "object") {
        const items = this.getRelationRows(model, row, key);
        if (condition.some && !items.some((item) => this.matchesWhere(relMeta.target, item, condition.some))) {
          return false;
        }
        if (condition.every && !items.every((item) => this.matchesWhere(relMeta.target, item, condition.every))) {
          return false;
        }
        if (condition.none && items.some((item) => this.matchesWhere(relMeta.target, item, condition.none))) {
          return false;
        }
        continue;
      }

      const actual = row[key];
      if (condition === null) {
        if (actual !== null && actual !== undefined) return false;
        continue;
      }

      if (condition instanceof Date || typeof condition !== "object") {
        if (!sameValue(actual, condition)) return false;
        continue;
      }

      const c = condition as Record<string, any>;
      if ("equals" in c && !sameValue(actual, c.equals)) return false;
      if ("not" in c) {
        if (c.not === null) {
          if (actual === null || actual === undefined) return false;
        } else if (sameValue(actual, c.not)) {
          return false;
        }
      }
      if ("in" in c && Array.isArray(c.in)) {
        if (!c.in.some((item) => sameValue(actual, item))) return false;
      }
      if ("notIn" in c && Array.isArray(c.notIn)) {
        if (c.notIn.some((item) => sameValue(actual, item))) return false;
      }

      const actualComp = toComparable(actual);
      if ("lt" in c && c.lt !== undefined) {
        const target = toComparable(c.lt);
        if (actualComp === null || target === null || !(actualComp < target)) return false;
      }
      if ("lte" in c && c.lte !== undefined) {
        const target = toComparable(c.lte);
        if (actualComp === null || target === null || !(actualComp <= target)) return false;
      }
      if ("gt" in c && c.gt !== undefined) {
        const target = toComparable(c.gt);
        if (actualComp === null || target === null || !(actualComp > target)) return false;
      }
      if ("gte" in c && c.gte !== undefined) {
        const target = toComparable(c.gte);
        if (actualComp === null || target === null || !(actualComp >= target)) return false;
      }
      if ("contains" in c && typeof c.contains === "string") {
        const hay = String(actual ?? "");
        const needle = c.contains;
        const matched = c.mode === "insensitive"
          ? hay.toLowerCase().includes(needle.toLowerCase())
          : hay.includes(needle);
        if (!matched) return false;
      }
      if ("startsWith" in c && typeof c.startsWith === "string") {
        const hay = String(actual ?? "");
        const needle = c.startsWith;
        const matched = c.mode === "insensitive"
          ? hay.toLowerCase().startsWith(needle.toLowerCase())
          : hay.startsWith(needle);
        if (!matched) return false;
      }
    }

    return true;
  }

  private sortRows(rows: RecordRow[], orderBy?: any): RecordRow[] {
    if (!orderBy) return rows;
    const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
    if (specs.length === 0) return rows;

    return [...rows].sort((a, b) => {
      for (const spec of specs) {
        for (const [field, dir] of Object.entries(spec)) {
          if (dir === undefined) continue;
          const direction = typeof dir === "string" ? dir : (dir as any).sort ?? "asc";
          const av = toComparable(a[field]);
          const bv = toComparable(b[field]);
          if (av === bv) continue;
          if (av === null) return 1;
          if (bv === null) return -1;
          if (av < bv) return direction === "desc" ? 1 : -1;
          if (av > bv) return direction === "desc" ? -1 : 1;
        }
      }
      return 0;
    });
  }

  private projectRow(
    model: ModelName,
    row: RecordRow,
    args?: { select?: Record<string, any>; include?: Record<string, any> },
  ): RecordRow {
    if (!args?.select && !args?.include) {
      return cloneValue(row);
    }

    const out: RecordRow = args.select ? {} : cloneValue(row);
    const spec = args.select ?? args.include ?? {};

    for (const [key, val] of Object.entries(spec)) {
      if (!val) continue;

      if (key === "_count") {
        const countObj: Record<string, number> = {};
        const selectSpec = typeof val === "object" && val.select ? val.select : {};
        for (const [relKey, enabled] of Object.entries(selectSpec)) {
          if (!enabled) continue;
          const whereClause = typeof enabled === "object" ? (enabled as any).where : undefined;
          const relMeta = this.getRelationTargetModel(model, relKey);
          const list = this.getRelationRows(model, row, relKey);
          countObj[relKey] = relMeta && whereClause
            ? list.filter((item) => this.matchesWhere(relMeta.target, item, whereClause)).length
            : list.length;
        }
        out._count = countObj;
        continue;
      }

      const relMeta = this.getRelationTargetModel(model, key);
      if (relMeta) {
        const subArgs = typeof val === "object" ? val : undefined;
        if (relMeta.isList) {
          let list = this.getRelationRows(model, row, key);
          if (subArgs?.where) {
            list = list.filter((item) => this.matchesWhere(relMeta.target, item, subArgs.where));
          }
          if (subArgs?.orderBy) {
            list = this.sortRows(list, subArgs.orderBy);
          }
          if (typeof subArgs?.skip === "number") {
            list = list.slice(subArgs.skip);
          }
          if (typeof subArgs?.take === "number") {
            list = list.slice(0, subArgs.take);
          }
          out[key] = list.map((item) => this.projectRow(relMeta.target, item, subArgs));
        } else {
          const related =
            model === "user" && key === "setting"
              ? this.tables.setting.find((r) => r.userId === row.id) ?? null
              : this.getRelationRow(model, row, key);
          out[key] = related ? this.projectRow(relMeta.target, related, subArgs) : null;
        }
        continue;
      }

      if (args.select) {
        out[key] = cloneValue(row[key]);
      }
    }

    return out;
  }

  private createRecord(model: ModelName, data: RecordRow): RecordRow {
    const defaults = this.getDefaults(model);
    const dateFields = this.getDateFields(model);
    const nestedCreates: Array<{ key: string; spec: any }> = [];
    const row: RecordRow = { ...defaults };

    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      const relMeta = this.getRelationTargetModel(model, key);
      if (relMeta && value && typeof value === "object") {
        nestedCreates.push({ key, spec: value });
        continue;
      }
      if (dateFields.has(key)) {
        row[key] = normalizeDate(value);
      } else {
        row[key] = cloneValue(value);
      }
    }

    this.checkUniqueConstraints(model, row);
    this.tables[model].push(row);

    for (const { key, spec } of nestedCreates) {
      const relMeta = this.getRelationTargetModel(model, key);
      if (!relMeta) continue;
      if (spec.create) {
        const items = Array.isArray(spec.create) ? spec.create : [spec.create];
        for (const item of items) {
          this.createRecord(relMeta.target, {
            ...item,
            ...(model === "user" ? { userId: row.id } : {}),
          });
        }
      }
    }

    return row;
  }

  private updateRecord(model: ModelName, row: RecordRow, data: RecordRow): RecordRow {
    const dateFields = this.getDateFields(model);
    const next: RecordRow = { ...row };

    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      if (dateFields.has(key)) {
        next[key] = normalizeDate(value);
      } else {
        next[key] = cloneValue(value);
      }
    }
    if ("updatedAt" in next && data.updatedAt === undefined) {
      next.updatedAt = new Date();
    }

    this.checkUniqueConstraints(model, next, row.id);
    Object.assign(row, next);
    return row;
  }

  private deleteRecord(model: ModelName, id: string): RecordRow | null {
    const table = this.tables[model];
    const index = table.findIndex((r) => r.id === id);
    if (index === -1) return null;
    const [removed] = table.splice(index, 1);

    // Handle cascading deletes and SetNull relations matching schema.prisma.
    if (model === "user") {
      for (const m of MODEL_NAMES) {
        if (m === "user") continue;
        this.tables[m] = this.tables[m].filter((r) => r.userId !== id);
      }
    } else if (model === "goal") {
      const milestoneIds = this.tables.milestone.filter((m) => m.goalId === id).map((m) => m.id);
      for (const mid of milestoneIds) {
        this.deleteRecord("milestone", mid);
      }
      for (const t of this.tables.task) {
        if (t.goalId === id) t.goalId = null;
      }
      for (const te of this.tables.timeEntry) {
        if (te.goalId === id) te.goalId = null;
      }
    } else if (model === "milestone") {
      for (const t of this.tables.task) {
        if (t.milestoneId === id) t.milestoneId = null;
      }
    } else if (model === "recurringTask") {
      for (const t of this.tables.task) {
        if (t.recurringTaskId === id) t.recurringTaskId = null;
      }
    } else if (model === "task") {
      const subtaskIds = this.tables.task.filter((t) => t.parentId === id).map((t) => t.id);
      for (const sid of subtaskIds) {
        this.deleteRecord("task", sid);
      }
      for (const te of this.tables.timeEntry) {
        if (te.taskId === id) te.taskId = null;
      }
      for (const s of this.tables.schedule) {
        if (s.taskId === id) s.taskId = null;
      }
    }

    return removed;
  }

  private createDelegate(model: ModelName) {
    const self = this;
    return {
      async findMany(args: any = {}) {
        let rows = self.tables[model].filter((r) => self.matchesWhere(model, r, args.where));
        rows = self.sortRows(rows, args.orderBy);
        if (typeof args.skip === "number") rows = rows.slice(args.skip);
        if (typeof args.take === "number") rows = rows.slice(0, args.take);
        return rows.map((r) => self.projectRow(model, r, args));
      },

      async findFirst(args: any = {}) {
        let rows = self.tables[model].filter((r) => self.matchesWhere(model, r, args.where));
        rows = self.sortRows(rows, args.orderBy);
        if (rows.length === 0) return null;
        return self.projectRow(model, rows[0], args);
      },

      async findFirstOrThrow(args: any = {}) {
        const found = await this.findFirst(args);
        if (!found) throw createNotFoundError(model);
        return found;
      },

      async findUnique(args: any = {}) {
        const found = self.tables[model].find((r) => self.matchesWhere(model, r, args.where));
        if (!found) return null;
        return self.projectRow(model, found, args);
      },

      async findUniqueOrThrow(args: any = {}) {
        const found = await this.findUnique(args);
        if (!found) throw createNotFoundError(model);
        return found;
      },

      async create(args: any) {
        const row = self.createRecord(model, args.data ?? {});
        return self.projectRow(model, row, args);
      },

      async createMany(args: any) {
        const items: RecordRow[] = Array.isArray(args.data) ? args.data : [args.data];
        let count = 0;
        for (const item of items) {
          try {
            self.createRecord(model, item);
            count += 1;
          } catch (error) {
            if (
              args.skipDuplicates &&
              error instanceof Prisma.PrismaClientKnownRequestError &&
              error.code === "P2002"
            ) {
              continue;
            }
            throw error;
          }
        }
        return { count };
      },

      async update(args: any) {
        const found = self.tables[model].find((r) => self.matchesWhere(model, r, args.where));
        if (!found) throw createNotFoundError(model);
        self.updateRecord(model, found, args.data ?? {});
        return self.projectRow(model, found, args);
      },

      async updateMany(args: any) {
        const rows = self.tables[model].filter((r) => self.matchesWhere(model, r, args.where));
        for (const row of rows) {
          self.updateRecord(model, row, args.data ?? {});
        }
        return { count: rows.length };
      },

      async upsert(args: any) {
        const found = self.tables[model].find((r) => self.matchesWhere(model, r, args.where));
        if (found) {
          self.updateRecord(model, found, args.update ?? {});
          return self.projectRow(model, found, args);
        }
        const created = self.createRecord(model, args.create ?? {});
        return self.projectRow(model, created, args);
      },

      async delete(args: any) {
        const found = self.tables[model].find((r) => self.matchesWhere(model, r, args.where));
        if (!found) throw createNotFoundError(model);
        const projected = self.projectRow(model, found, args);
        self.deleteRecord(model, found.id);
        return projected;
      },

      async deleteMany(args: any = {}) {
        const ids = self.tables[model]
          .filter((r) => self.matchesWhere(model, r, args.where))
          .map((r) => r.id);
        for (const id of ids) {
          self.deleteRecord(model, id);
        }
        return { count: ids.length };
      },

      async count(args: any = {}) {
        return self.tables[model].filter((r) => self.matchesWhere(model, r, args.where)).length;
      },

      async aggregate(args: any = {}) {
        const rows = self.tables[model].filter((r) => self.matchesWhere(model, r, args.where));
        const result: RecordRow = {};

        if (args._count) {
          if (args._count === true) {
            result._count = rows.length;
          } else {
            const c: Record<string, number> = {};
            for (const [k, enabled] of Object.entries(args._count)) {
              if (!enabled) continue;
              c[k] = k === "_all" ? rows.length : rows.filter((r) => r[k] !== null && r[k] !== undefined).length;
            }
            result._count = c;
          }
        }

        if (args._sum) {
          const s: Record<string, number | null> = {};
          for (const [k, enabled] of Object.entries(args._sum)) {
            if (!enabled) continue;
            const vals = rows.map((r) => r[k]).filter((v): v is number => typeof v === "number");
            s[k] = vals.length > 0 ? vals.reduce((acc, n) => acc + n, 0) : null;
          }
          result._sum = s;
        }

        if (args._max) {
          const m: Record<string, any> = {};
          for (const [k, enabled] of Object.entries(args._max)) {
            if (!enabled) continue;
            const vals = rows.map((r) => r[k]).filter((v) => v !== null && v !== undefined);
            if (vals.length === 0) {
              m[k] = null;
            } else {
              m[k] = vals.reduce((best, cur) =>
                (toComparable(cur) ?? 0) > (toComparable(best) ?? 0) ? cur : best,
              );
            }
          }
          result._max = m;
        }

        if (args._min) {
          const m: Record<string, any> = {};
          for (const [k, enabled] of Object.entries(args._min)) {
            if (!enabled) continue;
            const vals = rows.map((r) => r[k]).filter((v) => v !== null && v !== undefined);
            if (vals.length === 0) {
              m[k] = null;
            } else {
              m[k] = vals.reduce((best, cur) =>
                (toComparable(cur) ?? 0) < (toComparable(best) ?? 0) ? cur : best,
              );
            }
          }
          result._min = m;
        }

        return result;
      },

      async groupBy(args: any) {
        const rows = self.tables[model].filter((r) => self.matchesWhere(model, r, args.where));
        const byFields: string[] = Array.isArray(args.by) ? args.by : [args.by];
        const buckets = new Map<string, RecordRow[]>();

        for (const row of rows) {
          const key = JSON.stringify(byFields.map((f) => row[f]));
          const list = buckets.get(key);
          if (list) {
            list.push(row);
          } else {
            buckets.set(key, [row]);
          }
        }

        const results: RecordRow[] = [];
        for (const groupRows of buckets.values()) {
          const entry: RecordRow = {};
          for (const field of byFields) {
            entry[field] = cloneValue(groupRows[0][field]);
          }
          if (args._count) {
            const c: Record<string, number> = {};
            for (const [k, enabled] of Object.entries(args._count)) {
              if (!enabled) continue;
              c[k] = k === "_all" ? groupRows.length : groupRows.filter((r) => r[k] !== null && r[k] !== undefined).length;
            }
            entry._count = c;
          }
          results.push(entry);
        }

        return results;
      },
    };
  }
}
