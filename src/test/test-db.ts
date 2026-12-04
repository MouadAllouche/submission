import { Client } from "pg";

// Database tests run against a dedicated PostgreSQL database so they never
// touch development or production data. It is derived from DATABASE_URL
// (database name `kodikos_dev` becomes `kodikos_test`), or from an explicit
// TEST_DATABASE_URL.
export const TEST_DATABASE_NAME = "kodikos_test";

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

function adminDatabaseUrl(): string {
  const url = new URL(rawBaseUrl());
  url.pathname = "/postgres";
  return url.toString();
}

// Creates the test database if it does not exist. The connecting role must
// have CREATEDB (the local development superuser does).
export async function ensureTestDatabase(): Promise<string> {
  const name = testDatabaseName();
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
