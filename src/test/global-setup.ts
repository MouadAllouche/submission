import "dotenv/config";
import { execFileSync } from "node:child_process";
import { ensureTestDatabase, TEST_DATABASE_NAME, assertSafeTestDatabaseName } from "./test-db";

// Vitest global setup: prepare the dedicated PostgreSQL test database and
// apply the real Prisma migrations before any test file runs.
export default async function setup(): Promise<void> {
  const databaseUrl = await ensureTestDatabase();
  const name = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ""));
  assertSafeTestDatabaseName(name);
  if (name !== TEST_DATABASE_NAME) {
    throw new Error(`Refusing to migrate non-test database "${name}".`);
  }

  const npx = process.platform === "win32" ? "npx.cmd" : "npx";

  execFileSync(npx, ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
}
