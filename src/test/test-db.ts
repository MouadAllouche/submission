import { Client } from "pg";

// Database tests run against a dedicated PostgreSQL database so they never
// touch development or production data. It is derived from DATABASE_URL
// (database name `kodikos_dev` becomes `kodikos_test`), or from an explicit
// TEST_DATABASE_URL.
export const TEST_DATABASE_NAME = "kodikos_test";

const FORBIDDEN_DATABASE_NAMES = new Set([
  "kodikos_dev",
  "kodikos_prod",
  "kodikos_production",
  "production",
  "postgres",
]);

function rawBaseUrl(): string {
  const raw = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!raw) {
    throw new Error(
      "DATABASE_URL (or TEST_DATABASE_URL) must be set to run database tests",
    );
  }
  return raw;
}

export function testDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) {
    return process.env.TEST_DATABASE_URL;
  }
  const url = new URL(rawBaseUrl());
  url.pathname = `/${TEST_DATABASE_NAME}`;
  return url.toString();
}

function testDatabaseName(): string {
  if (process.env.TEST_DATABASE_URL) {
    return decodeURIComponent(
      new URL(process.env.TEST_DATABASE_URL).pathname.replace(/^\//, ""),
    );
  }
  return TEST_DATABASE_NAME;
}

export function assertSafeTestDatabaseName(name: string): void {
  if (name !== TEST_DATABASE_NAME) {
    throw new Error(
      `Refusing to run destructive test setup against "${name}". ` +
        `Tests may only target the dedicated "${TEST_DATABASE_NAME}" database.`,
    );
  }
  if (FORBIDDEN_DATABASE_NAMES.has(name)) {
    throw new Error(
      `Refusing to run destructive test setup against forbidden database "${name}".`,
    );
  }
}

function adminDatabaseUrl(): string {
  const url = new URL(rawBaseUrl());
  url.pathname = "/postgres";
  return url.toString();
}

// Creates the test database if it does not exist. The connecting role must
// have CREATEDB (the local development superuser does).
export async function ensureTestDatabase(): Promise<string> {
  const name = testDatabaseName();
  assertSafeTestDatabaseName(name);
  const client = new Client({ connectionString: adminDatabaseUrl() });
  await client.connect();
  try {
    const existing = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [name],
    );
    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
    }
  } finally {
    await client.end();
  }
  return testDatabaseUrl();
}

// Hard guard used before any destructive test cleanup.
export async function assertSafeDatabaseConnection(
  query: <T = unknown>(sql: string) => Promise<T>,
): Promise<void> {
  const rows = (await query(
    "SELECT current_database() AS db",
  )) as Array<{ db: string }>;
  const current = rows[0]?.db;
  if (current !== TEST_DATABASE_NAME) {
    throw new Error(
      `Refusing destructive test cleanup on database "${String(current)}"; ` +
        `expected "${TEST_DATABASE_NAME}".`,
    );
  }
}
