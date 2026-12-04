import "dotenv/config";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Mirrors src/test/test-db.ts. Kept inline so the native Vite config loader
// does not need a TypeScript extension import.
function testDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) {
    return process.env.TEST_DATABASE_URL;
  }
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    throw new Error("DATABASE_URL must be set to run database tests");
  }
  const url = new URL(raw);
  url.pathname = "/kodikos_test";
  return url.toString();
}

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    globalSetup: ["./src/test/global-setup.ts"],
    // DB integration tests share one real PostgreSQL test database, so run test
    // files sequentially to avoid cross-file truncation races.
    fileParallelism: false,
    env: {
      // Database tests use the dedicated test database, never the dev one.
      DATABASE_URL: testDatabaseUrl(),
    },
  },
});
