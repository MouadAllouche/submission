#!/usr/bin/env node
/**
 * Kodikos initial administrator bootstrap helper.
 *
 * Invoked by scripts/setup-openscaler.sh AFTER migrations have been applied and
 * AFTER the service is healthy. It is intentionally NOT a public endpoint and is
 * never exposed by the Next.js app.
 *
 * Security properties:
 *   * The plaintext password is generated inside this process, never accepted
 *     from argv/env, never written to a file, .env, database, or log.
 *   * It is printed once on stdout only AFTER the INSERT is committed and the
 *     row has been verified. The database stores only the Argon2id hash.
 *   * No duplicate admin is created and no existing password is reset.
 *   * The hash and connection string are never printed.
 *
 * Usage:
 *   node scripts/bootstrap-admin.mjs --check
 *   node scripts/bootstrap-admin.mjs --email admin@example.com \
 *     [--name "Kodikos Administrator"] [--login-url https://host/mentor/login]
 *
 * Exit codes:
 *   --check : 0 = an admin exists, 3 = no admin, 1 = error
 *   create  : 0 = admin exists or was created, 1 = error
 */

import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";

import { hash as argon2Hash } from "@node-rs/argon2";
import pg from "pg";

// Test-only escape hatch. Captured BEFORE loading .env so a crafted .env cannot
// enable it, and never set by scripts/setup-openscaler.sh.
const TEST_ALLOW_NONPROD = process.env.KODIKOS_ADMIN_TEST_ALLOW_NONPROD === "1";

// Must match src/lib/auth/password.ts exactly (OWASP Argon2id baseline).
const ARGON2_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

const require = createRequire(import.meta.url);

const EXPECTED_DB_NAME = "kodikos_prod";
const EXPECTED_DB_USER = "kodikos_app";
const EXPECTED_DB_HOSTS = new Set(["127.0.0.1", "localhost"]);
const EXPECTED_DB_PORT = "5432";
const ADVISORY_LOCK_KEY = "kodikos:initial-admin:v1";
const DEFAULT_LOGIN_URL = "http://127.0.0.1:3000/mentor/login";
const PASSWORD_LENGTH = 28;
// No 0/O/1/l/I to keep the one-time credential easy to copy by hand.
const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

class BootstrapError extends Error {}

function fail(message) {
  throw new BootstrapError(message);
}

function parseArgs(argv) {
  const options = { check: false, email: "", name: "Kodikos Administrator", loginUrl: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) fail(`${arg} requires a value.`);
      i += 1;
      return value;
    };
    switch (arg) {
      case "--check":
        options.check = true;
        break;
      case "--email":
        options.email = next();
        break;
      case "--name":
        options.name = next();
        break;
      case "--login-url":
        options.loginUrl = next();
        break;
      case "--help":
      case "-h":
        printUsage();
        process.exit(0);
      default:
        fail(`Unknown option: ${arg}`);
    }
  }
  return options;
}

function printUsage() {
  process.stdout.write(
    [
      "Kodikos initial administrator bootstrap helper",
      "",
      "Usage:",
      "  node scripts/bootstrap-admin.mjs --check",
      "  node scripts/bootstrap-admin.mjs --email <email> [--name <name>] [--login-url <url>]",
      "",
      "This helper is normally invoked by scripts/setup-openscaler.sh.",
      "The password is generated internally and shown once after a committed insert.",
      "",
    ].join("\n"),
  );
}

function loadDatabaseUrl() {
  // If the caller explicitly points at an env file, use it. Otherwise prefer the
  // repository .env, which is the authoritative production configuration.
  const envPath = process.env.KODIKOS_ENV_FILE || path.resolve(process.cwd(), ".env");
  if (existsSync(envPath)) {
    // Lazy import so --help works even before `npm ci`.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const dotenv = require("dotenv");
    dotenv.config({ path: envPath, override: true, quiet: true });
  }
  const url = process.env.DATABASE_URL || "";
  if (!url) fail("DATABASE_URL is not set. Expected it in the application .env file.");
  return url;
}

function assertSafeDatabase(urlString) {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    fail("DATABASE_URL is not a valid URL.");
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    fail("DATABASE_URL must use postgres:// or postgresql://.");
  }
  const name = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  const user = decodeURIComponent(url.username);
  const host = url.hostname;
  const port = url.port || EXPECTED_DB_PORT;

  if (!TEST_ALLOW_NONPROD) {
    if (name !== EXPECTED_DB_NAME) {
      fail(
        `Refusing to bootstrap against database '${name}'. ` +
          `Expected exactly '${EXPECTED_DB_NAME}'. kodikos_dev, kodikos_test, ` +
          "and any other target are rejected.",
      );
    }
    if (user !== EXPECTED_DB_USER) {
      fail(`Refusing to use database user '${user}'. Expected '${EXPECTED_DB_USER}'.`);
    }
    if (!EXPECTED_DB_HOSTS.has(host)) {
      fail(`Refusing to use database host '${host}'. Expected 127.0.0.1 or localhost.`);
    }
    if (port !== EXPECTED_DB_PORT) {
      fail(`Refusing to use database port '${port}'. Expected ${EXPECTED_DB_PORT}.`);
    }
  } else {
    if (name === "kodikos_dev" || name === "kodikos_test" || /(^|[_-])(dev|test)([_-]|$)/i.test(name)) {
      fail(`Test override still refuses dev/test database '${name}'.`);
    }
    process.stderr.write(
      "[bootstrap-admin] TEST OVERRIDE ACTIVE: non-production database target accepted. " +
        "This must never be used for a real installation.\n",
    );
  }
  return { name, user, host, port };
}

function createPassword() {
  const alphabetLength = PASSWORD_ALPHABET.length;
  const maxUnbiased = 256 - (256 % alphabetLength);
  let out = "";
  while (out.length < PASSWORD_LENGTH) {
    const chunk = randomBytes(PASSWORD_LENGTH * 2);
    for (const byte of chunk) {
      if (byte >= maxUnbiased) continue;
      out += PASSWORD_ALPHABET[byte % alphabetLength];
      if (out.length === PASSWORD_LENGTH) break;
    }
  }
  return out;
}

function validateEmail(email) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fail(`Invalid administrator email: ${email}`);
  }
}

async function withClient(connectionString, fn) {
  const client = new pg.Client({ connectionString });
  client.on("error", () => {
    /* handled by the awaited call */
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end().catch(() => {});
  }
}

async function countAdmins(client) {
  const result = await client.query("SELECT count(*)::int AS count FROM staff_users WHERE role = 'admin'");
  return result.rows[0]?.count ?? 0;
}

async function runCheck(client) {
  const count = await countAdmins(client);
  if (count > 0) {
    process.stdout.write("admin_exists\n");
    return 0;
  }
  process.stdout.write("no_admin\n");
  return 3;
}

async function createAdmin(client, options, loginUrl) {
  // Serialise concurrent bootstraps. The lock is released when the transaction
  // ends (commit or rollback).
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [ADVISORY_LOCK_KEY]);

    const existing = await countAdmins(client);
    if (existing > 0) {
      await client.query("COMMIT");
      process.stdout.write(
        "An administrator account already exists. No duplicate was created and no password was reset.\n" +
          "Its password cannot be retrieved: only an Argon2id hash is stored.\n",
      );
      return 0;
    }

    const emailConflict = await client.query("SELECT 1 FROM staff_users WHERE email = $1 LIMIT 1", [
      options.email,
    ]);
    if (emailConflict.rowCount > 0) {
      fail(
        `A staff account already uses ${options.email} but is not an administrator. ` +
          "Refusing to modify it. Choose a different --admin-email.",
      );
    }

    const password = createPassword();
    let passwordHash;
    try {
      passwordHash = await argon2Hash(password, ARGON2_OPTIONS);
    } catch {
      fail("Failed to hash the generated password. No account was created.");
    }
    if (!passwordHash || passwordHash === password) {
      fail("Password hashing produced an unexpected result. No account was created.");
    }

    const id = randomUUID();
    const inserted = await client.query(
      `INSERT INTO staff_users (id, email, name, password_hash, role, active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'admin', true, now(), now())`,
      [id, options.email, options.name, passwordHash],
    );
    if (inserted.rowCount !== 1) {
      fail("The administrator INSERT did not affect exactly one row.");
    }

    const verified = await client.query(
      "SELECT id, email, role, active FROM staff_users WHERE id = $1 AND role = 'admin'",
      [id],
    );
    if (verified.rowCount !== 1 || verified.rows[0].email !== options.email || verified.rows[0].active !== true) {
      fail("Administrator row could not be verified after insert. Rolling back.");
    }

    await client.query("COMMIT");

    // Only now, after a committed and verified insert, reveal the credentials.
    printCredentials(options.email, password, loginUrl);
    return 0;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

function printCredentials(email, password, loginUrl) {
  const line = "=".repeat(60);
  const usingLocal = loginUrl === DEFAULT_LOGIN_URL;
  const out = [
    "",
    line,
    "KODIKOS INITIAL ADMIN ACCOUNT CREATED",
    line,
    "",
    `Login URL:  ${loginUrl}`,
    `Email:      ${email}`,
    `Password:   ${password}`,
    "",
    "IMPORTANT: SAVE THESE CREDENTIALS NOW.",
    "The plaintext password will not be stored or shown again.",
    "Only its Argon2id hash exists in the database.",
    line,
    "",
  ];
  if (usingLocal) {
    out.push(
      "NOTE: http://127.0.0.1:3000 is only reachable on the VM. The production",
      "__Host-kodikos_session cookie is Secure, so browser login must use HTTPS",
      "through your existing Cloudflare hostname.",
      "",
    );
  }
  process.stdout.write(out.join("\n"));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options.check) {
    if (!options.email) fail("--email is required when creating the administrator.");
    validateEmail(options.email);
    if (!options.name.trim()) fail("--name cannot be empty.");
  }

  const connectionString = loadDatabaseUrl();
  assertSafeDatabase(connectionString);

  const loginUrl = options.loginUrl || DEFAULT_LOGIN_URL;
  if (!/^https?:\/\/[^\s]+$/i.test(loginUrl)) {
    fail(`Invalid --login-url: ${loginUrl}`);
  }

  return withClient(connectionString, async (client) => {
    if (options.check) {
      return runCheck(client);
    }
    return createAdmin(client, options, loginUrl);
  });
}

main()
  .then((code) => {
    process.exitCode = code ?? 0;
  })
  .catch((error) => {
    if (error instanceof BootstrapError) {
      process.stderr.write(`[bootstrap-admin] ERROR: ${error.message}\n`);
    } else {
      // Never echo connection strings or hashes. Keep the message generic.
      process.stderr.write(
        `[bootstrap-admin] ERROR: administrator bootstrap failed (${error?.code || "unknown"}). ` +
          "No credentials were displayed. Check PostgreSQL availability and migrations, then rerun.\n",
      );
    }
    process.exitCode = 1;
  });
