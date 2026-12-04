import "dotenv/config";
import { execFileSync } from "node:child_process";
import { ensureTestDatabase } from "./test-db";

// Vitest global setup: prepare the dedicated PostgreSQL test database and
// apply the real Prisma migrations before any test file runs.
export default async function setup(): Promise<void> {
  const databaseUrl = await ensureTestDatabase();
  const npx = process.platform === "win32" ? "npx.cmd" : "npx";

  execFileSync(npx, ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
}
