import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.setting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      theme: "light",
      year: 2027,
    },
  });

  console.log("Database seed completed.");
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    throw error;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
