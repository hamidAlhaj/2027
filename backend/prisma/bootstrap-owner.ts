import path from "node:path";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "@prisma/client";

import { normalizeEmail } from "../src/auth/email";
import { hashPassword } from "../src/auth/password.service";

const LEGACY_OWNER_ID = "legacy-owner";
const LEGACY_OWNER_EMAIL = "legacy-owner@bootstrap.invalid";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface BootstrapOwnerResult {
  ownerId: string;
  ownerEmail: string;
  createdOwner: boolean;
  legacyOwnerRemoved: boolean;
  reassigned: {
    goals: number;
    milestones: number;
    recurringTasks: number;
    tasks: number;
    timeEntries: number;
    schedules: number;
    settings: number;
  };
}

function validateBootstrapInput(rawEmail: string, password: string): string {
  const email = normalizeEmail(rawEmail);

  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    throw new Error("OWNER_EMAIL must be a valid email address.");
  }

  if (email === LEGACY_OWNER_EMAIL) {
    throw new Error("OWNER_EMAIL cannot use the internal bootstrap placeholder email.");
  }

  if (password.length < 8 || password.length > 128) {
    throw new Error("OWNER_PASSWORD must be between 8 and 128 characters.");
  }

  return email;
}

/**
 * Assigns every record created before authentication existed (owned by the
 * disabled legacy placeholder user) to the configured owner account.
 * Existing data is never deleted; if the owner account already exists its
 * password and existing records are left untouched.
 */
export async function bootstrapOwner(
  prisma: PrismaClient,
  rawEmail: string,
  password: string,
): Promise<BootstrapOwnerResult> {
  const email = validateBootstrapInput(rawEmail, password);
  const passwordHash = await hashPassword(password);
  const now = new Date();

  return prisma.$transaction(
    async (tx) => {
      const legacyOwner = await tx.user.findUnique({
        where: { id: LEGACY_OWNER_ID },
      });
      let owner = await tx.user.findUnique({ where: { email } });
      let createdOwner = false;

      if (!owner && (!legacyOwner || legacyOwner.email !== email)) {
        owner = await tx.user.create({
          data: {
            email,
            passwordHash,
          },
        });
        createdOwner = true;
      }

      if (!owner) {
        throw new Error("Unable to resolve the owner account.");
      }

      const reassigned = {
        goals: 0,
        milestones: 0,
        recurringTasks: 0,
        tasks: 0,
        timeEntries: 0,
        schedules: 0,
        settings: 0,
      };
      let legacyOwnerRemoved = false;

      if (legacyOwner && legacyOwner.id !== owner.id) {
        // Keep at most one active timer per user when merging a pre-existing
        // owner account with legacy records.
        const [legacyActive, ownerActive] = await Promise.all([
          tx.timeEntry.findMany({
            where: { userId: legacyOwner.id, endAt: null },
          }),
          tx.timeEntry.findFirst({
            where: { userId: owner.id, endAt: null },
            select: { id: true },
          }),
        ]);

        if (ownerActive && legacyActive.length > 0) {
          for (const entry of legacyActive) {
            const durationMinutes = Math.max(
              1,
              Math.ceil((now.getTime() - entry.startAt.getTime()) / 60000),
            );
            await tx.timeEntry.update({
              where: { id: entry.id },
              data: { endAt: now, durationMinutes },
            });
          }
        }

        reassigned.goals = (
          await tx.goal.updateMany({
            where: { userId: legacyOwner.id },
            data: { userId: owner.id },
          })
        ).count;
        reassigned.milestones = (
          await tx.milestone.updateMany({
            where: { userId: legacyOwner.id },
            data: { userId: owner.id },
          })
        ).count;
        reassigned.recurringTasks = (
          await tx.recurringTask.updateMany({
            where: { userId: legacyOwner.id },
            data: { userId: owner.id },
          })
        ).count;
        reassigned.tasks = (
          await tx.task.updateMany({
            where: { userId: legacyOwner.id },
            data: { userId: owner.id },
          })
        ).count;
        reassigned.timeEntries = (
          await tx.timeEntry.updateMany({
            where: { userId: legacyOwner.id },
            data: { userId: owner.id },
          })
        ).count;
        reassigned.schedules = (
          await tx.schedule.updateMany({
            where: { userId: legacyOwner.id },
            data: { userId: owner.id },
          })
        ).count;

        const [legacySetting, ownerSetting] = await Promise.all([
          tx.setting.findUnique({ where: { userId: legacyOwner.id } }),
          tx.setting.findUnique({ where: { userId: owner.id } }),
        ]);

        if (legacySetting) {
          if (ownerSetting) {
            await tx.setting.delete({ where: { id: legacySetting.id } });
          } else {
            await tx.setting.update({
              where: { id: legacySetting.id },
              data: { userId: owner.id },
            });
            reassigned.settings = 1;
          }
        }

        await tx.user.delete({ where: { id: legacyOwner.id } });
        legacyOwnerRemoved = true;
      } else if (
        legacyOwner &&
        legacyOwner.id === owner.id &&
        legacyOwner.email === LEGACY_OWNER_EMAIL
      ) {
        throw new Error("Unable to resolve the owner account.");
      }

      const ownerSetting = await tx.setting.findUnique({
        where: { userId: owner.id },
      });

      if (!ownerSetting) {
        await tx.setting.create({
          data: { userId: owner.id, theme: "light", year: 2027 },
        });
      }

      return {
        ownerId: owner.id,
        ownerEmail: owner.email,
        createdOwner,
        legacyOwnerRemoved,
        reassigned,
      };
    },
    { timeout: 60_000 },
  );
}

async function main() {
  loadEnv({ path: path.resolve(__dirname, "../.env"), quiet: true });

  const rawEmail = process.env.OWNER_EMAIL?.trim();
  const password = process.env.OWNER_PASSWORD;

  if (!rawEmail || !password) {
    throw new Error(
      "Set OWNER_EMAIL and OWNER_PASSWORD to bootstrap the owner account.",
    );
  }

  const prisma = new PrismaClient();

  try {
    const result = await bootstrapOwner(prisma, rawEmail, password);
    console.log(`Owner account ready: ${result.ownerEmail}`);
    console.log(
      `Created owner: ${result.createdOwner}; removed legacy placeholder: ${result.legacyOwnerRemoved}`,
    );
    console.log(
      `Reassigned records: ${JSON.stringify(result.reassigned)}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(
      "Owner bootstrap failed:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  });
}
