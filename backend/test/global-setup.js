const path = require("path");
const { execFileSync } = require("child_process");
const dotenv = require("dotenv");
const { PrismaClient } = require("@prisma/client");

function deriveTestUrl(rawUrl) {
  const url = new URL(rawUrl);
  const databaseName = url.pathname.replace(/^\//, "");

  if (!databaseName) {
    throw new Error("DATABASE_URL does not contain a database name");
  }

  url.pathname = `/${databaseName.endsWith("_test") ? databaseName : `${databaseName}_test`}`;
  return url.toString();
}

module.exports = async () => {
  dotenv.config({ path: path.resolve(__dirname, "../.env"), quiet: true });

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured for backend tests");
  }

  const testUrl = deriveTestUrl(databaseUrl);
  const databaseName = new URL(testUrl).pathname.replace(/^\//, "");

  if (!databaseName.endsWith("_test")) {
    throw new Error("Refusing to use a non-test database for backend tests");
  }

  const adminUrl = new URL(testUrl);
  adminUrl.pathname = "/postgres";

  const admin = new PrismaClient({
    datasources: { db: { url: adminUrl.toString() } },
  });

  try {
    const existing = await admin.$queryRawUnsafe(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      databaseName,
    );

    if (existing.length === 0) {
      await admin.$executeRawUnsafe(`CREATE DATABASE "${databaseName}"`);
    }
  } finally {
    await admin.$disconnect();
  }

  const prismaCli = path.resolve(
    __dirname,
    "../node_modules/prisma/build/index.js",
  );

  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: path.resolve(__dirname, ".."),
    env: {
      ...process.env,
      DATABASE_URL: testUrl,
      // The test database is reached through a connection pooler, where a
      // session-level migration advisory lock can outlive a finished CLI run
      // and block the next test invocation. Test runs are serialized by Jest
      // (maxWorkers: 1), so the advisory lock is not needed here.
      PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK: "true",
    },
    stdio: "pipe",
  });
};
