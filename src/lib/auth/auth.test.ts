import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { assertSafeDatabaseConnection } from "@/test/test-db";
import {
  digestTeamCodeInput,
  normalizeTeamCode,
} from "./team-code";
import { hashPassword, verifyPassword } from "./password";
import {
  SESSION_COOKIE_NAME,
  createSession,
  getSessionByToken,
} from "./session";
import { POST as teamLogin } from "@/app/api/auth/team-login/route";
import { POST as staffLogin } from "@/app/api/auth/staff-login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { POST as resetCode } from "@/app/api/admin/teams/reset-code/route";
import { GET as me } from "@/app/api/me/route";

function jsonRequest(
  url: string,
  body: unknown,
  options: { cookie?: string; ip?: string; origin?: string } = {},
): NextRequest {
  const headers = new Headers({
    "content-type": "application/json",
    origin: options.origin ?? "http://localhost:3000",
    "sec-fetch-site": "same-origin",
  });
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.ip) headers.set("x-forwarded-for", options.ip);
  return new NextRequest(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function getRequest(
  url: string,
  options: { cookie?: string } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  return new NextRequest(url, { method: "GET", headers });
}

function cookieHeader(token: string): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

async function createTeamWithCode(code: string) {
  return prisma.team.create({
    data: {
      name: "Team Alpha",
      nameKey: "team alpha",
      codeDigest: digestTeamCodeInput(code),
    },
  });
}

async function createStaff(email: string, password: string, role: "admin" | "business" | "marketing" | "technical") {
  return prisma.staffUser.create({
    data: {
      email,
      name: `Staff ${role}`,
      passwordHash: await hashPassword(password),
      role,
      active: true,
    },
  });
}

beforeEach(async () => {
  process.env.TEAM_CODE_HMAC_KEY = "test-team-code-hmac-key";
  process.env.SESSION_SECRET = "test-session-secret";
  await assertSafeDatabaseConnection(async (sql) => prisma.$queryRawUnsafe(sql));
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_log", "import_runs", "github_deliveries", "github_checks", "scores", "ranking_publication", "submission_period", "deliverable_files", "submissions", "sessions", "participants", "teams", "staff_users" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("team code normalization and HMAC digest (D-38/D-25)", () => {
  it("trims surrounding whitespace and removes only U+200E/U+200F", () => {
    expect(normalizeTeamCode("  ABCD-EFGH  ")).toBe("ABCD-EFGH");
    expect(normalizeTeamCode("\u200EABCD\u200F-EFGH\u200E")).toBe("ABCD-EFGH");
  });

  it("preserves capitalization, hyphens, internal whitespace and other chars", () => {
    expect(normalizeTeamCode("  Ab-C D  ")).toBe("Ab-C D");
    expect(normalizeTeamCode("ÅBÇ-123")).toBe("ÅBÇ-123");
  });

  it("produces the same digest for equivalent normalized inputs", () => {
    const a = digestTeamCodeInput("  ABCD-EFGH  ");
    const b = digestTeamCodeInput("\u200EABCD-EFGH\u200F");
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is case-sensitive and hyphen-sensitive", () => {
    const base = digestTeamCodeInput("ABCD-EFGH");
    expect(digestTeamCodeInput("abcd-efgh")).not.toBe(base);
    expect(digestTeamCodeInput("ABCDEFGH")).not.toBe(base);
    expect(digestTeamCodeInput("ABCD - EFGH")).not.toBe(base);
  });
});

describe("team login", () => {
  it("logs in with the correct team code and sets a session cookie", async () => {
    const team = await createTeamWithCode("ABCD-EFGH");

    const res = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: "ABCD-EFGH" }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true });
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");
    expect(setCookie).not.toContain("ABCD-EFGH");

    const sessions = await prisma.session.findMany({ where: { teamId: team.id } });
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejects an incorrect team code with a generic error", async () => {
    await createTeamWithCode("ABCD-EFGH");
    const res = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: "WRONG-CODE" }),
    );
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Invalid credentials" });
  });

  it("rejects case and hyphen variants", async () => {
    await createTeamWithCode("ABCD-EFGH");

    for (const variant of ["abcd-efgh", "ABCD-EFGH".toLowerCase(), "ABCDEFGH", "ABCD EFGH"]) {
      const res = await teamLogin(
        jsonRequest("http://localhost:3000/api/auth/team-login", { code: variant }, { ip: `10.0.0.${variant.length}` }),
      );
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Invalid credentials" });
    }
  });

  it("accepts codes that differ only by surrounding whitespace / bidi marks", async () => {
    await createTeamWithCode("ABCD-EFGH");
    const res = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: " \u200EABCD-EFGH\u200F " }),
    );
    expect(res.status).toBe(200);
  });

  it("returns the same generic error for missing and invalid codes", async () => {
    const missing = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: "NOPE-NOPE" }),
    );
    const invalid = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: "" }),
    );
    expect(await missing.json()).toEqual(await invalid.json());
  });

  it("does not return 429 for repeated team login attempts (no application rate limiting)", async () => {
    await createTeamWithCode("ABCD-EFGH");
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await teamLogin(
        jsonRequest(
          "http://localhost:3000/api/auth/team-login",
          { code: "WRONG-CODE" },
          { ip: "203.0.113.10" },
        ),
      );
      statuses.push(res.status);
    }
    expect(statuses).not.toContain(429);
    expect(statuses.every((status) => status === 401)).toBe(true);

    // A valid login from the same client still succeeds after failed attempts.
    const ok = await teamLogin(
      jsonRequest(
        "http://localhost:3000/api/auth/team-login",
        { code: "ABCD-EFGH" },
        { ip: "203.0.113.10" },
      ),
    );
    expect(ok.status).toBe(200);
  });
});

describe("staff login and password hashing", () => {
  it("hashes and verifies passwords with Argon2id", async () => {
    const hashValue = await hashPassword("correct horse battery staple");
    expect(hashValue.startsWith("$argon2id$")).toBe(true);
    await expect(verifyPassword(hashValue, "correct horse battery staple")).resolves.toBe(true);
    await expect(verifyPassword(hashValue, "wrong password")).resolves.toBe(false);
  });

  it("logs in staff with correct credentials and rejects wrong ones generically", async () => {
    await createStaff("admin@example.test", "Password123!", "admin");

    const ok = await staffLogin(
      jsonRequest("http://localhost:3000/api/auth/staff-login", {
        email: "admin@example.test",
        password: "Password123!",
      }),
    );
    expect(ok.status).toBe(200);
    expect((ok.headers.get("set-cookie") ?? "")).toContain(`${SESSION_COOKIE_NAME}=`);

    const bad = await staffLogin(
      jsonRequest(
        "http://localhost:3000/api/auth/staff-login",
        { email: "admin@example.test", password: "wrong" },
        { ip: "203.0.113.20" },
      ),
    );
    expect(bad.status).toBe(401);
    expect(await bad.json()).toEqual({ error: "Invalid credentials" });

    const missing = await staffLogin(
      jsonRequest(
        "http://localhost:3000/api/auth/staff-login",
        { email: "nobody@example.test", password: "wrong" },
        { ip: "203.0.113.21" },
      ),
    );
    expect(missing.status).toBe(401);
    expect(await missing.json()).toEqual({ error: "Invalid credentials" });
  });

  it("rejects inactive staff accounts", async () => {
    const staff = await createStaff("mentor@example.test", "Password123!", "marketing");
    await prisma.staffUser.update({ where: { id: staff.id }, data: { active: false } });

    const res = await staffLogin(
      jsonRequest("http://localhost:3000/api/auth/staff-login", {
        email: "mentor@example.test",
        password: "Password123!",
      }),
    );
    expect(res.status).toBe(401);
  });

  it("does not return 429 for repeated staff login attempts (no application rate limiting)", async () => {
    await createStaff("admin@example.test", "Password123!", "admin");
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await staffLogin(
        jsonRequest(
          "http://localhost:3000/api/auth/staff-login",
          { email: "admin@example.test", password: "wrong" },
          { ip: "203.0.113.30" },
        ),
      );
      statuses.push(res.status);
    }
    expect(statuses).not.toContain(429);
    expect(statuses.every((status) => status === 401)).toBe(true);

    // Valid credentials still succeed after failed attempts.
    const ok = await staffLogin(
      jsonRequest(
        "http://localhost:3000/api/auth/staff-login",
        { email: "admin@example.test", password: "Password123!" },
        { ip: "203.0.113.30" },
      ),
    );
    expect(ok.status).toBe(200);
  });
});

describe("sessions, logout, and me", () => {
  it("returns the current team session identity from the server session", async () => {
    const team = await createTeamWithCode("TEAM-1111");
    const login = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: "TEAM-1111" }),
    );
    const setCookie = login.headers.get("set-cookie") ?? "";
    const token = setCookie.split(";")[0]?.split("=")[1] ?? "";
    expect(token).toBeTruthy();

    const res = await me(getRequest("http://localhost:3000/api/me", { cookie: cookieHeader(token) }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      authenticated: true,
      subjectType: "team",
      teamId: team.id,
      staffId: null,
      role: null,
    });
  });

  it("logs out and revokes the session", async () => {
    await createTeamWithCode("TEAM-2222");
    const login = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: "TEAM-2222" }),
    );
    const token = (login.headers.get("set-cookie") ?? "").split(";")[0]?.split("=")[1] ?? "";

    const out = await logout(
      new NextRequest("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: {
          cookie: cookieHeader(token),
          origin: "http://localhost:3000",
          "sec-fetch-site": "same-origin",
        },
      }),
    );
    expect(out.status).toBe(200);
    expect((out.headers.get("set-cookie") ?? "").toLowerCase()).toContain("max-age=0");

    const after = await me(getRequest("http://localhost:3000/api/me", { cookie: cookieHeader(token) }));
    expect(after.status).toBe(401);
  });

  it("rejects expired sessions", async () => {
    const team = await createTeamWithCode("TEAM-3333");
    const { token } = await createSession({ type: "team", teamId: team.id });
    // Force expiry in the past.
    await prisma.session.updateMany({
      where: { teamId: team.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const session = await getSessionByToken(token);
    expect(session).toBeNull();

    const res = await me(getRequest("http://localhost:3000/api/me", { cookie: cookieHeader(token) }));
    expect(res.status).toBe(401);
  });

  it("revokes existing team sessions when a code is reset by an admin", async () => {
    const admin = await createStaff("owner@example.test", "Password123!", "admin");
    const team = await createTeamWithCode("TEAM-4444");

    const teamLoginRes = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: "TEAM-4444" }),
    );
    const teamToken = (teamLoginRes.headers.get("set-cookie") ?? "").split(";")[0]?.split("=")[1] ?? "";
    expect((await me(getRequest("http://localhost:3000/api/me", { cookie: cookieHeader(teamToken) }))).status).toBe(200);

    const adminLoginRes = await staffLogin(
      jsonRequest("http://localhost:3000/api/auth/staff-login", { email: "owner@example.test", password: "Password123!" }),
    );
    const adminToken = (adminLoginRes.headers.get("set-cookie") ?? "").split(";")[0]?.split("=")[1] ?? "";

    const resetRes = await resetCode(
      jsonRequest(
        "http://localhost:3000/api/admin/teams/reset-code",
        { teamId: team.id },
        { cookie: cookieHeader(adminToken) },
      ),
    );
    expect(resetRes.status).toBe(200);
    const resetBody = await resetRes.json();
    expect(resetBody.ok).toBe(true);
    expect(resetBody.teamId).toBe(team.id);
    expect(typeof resetBody.teamCode).toBe("string");
    expect(resetBody.teamCode).not.toContain("TEAM-4444");

    // Old team session is invalidated.
    const after = await me(getRequest("http://localhost:3000/api/me", { cookie: cookieHeader(teamToken) }));
    expect(after.status).toBe(401);

    // Old code no longer works; new code works.
    const oldCode = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: "TEAM-4444" }, { ip: "203.0.113.55" }),
    );
    expect(oldCode.status).toBe(401);

    const newCode = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: resetBody.teamCode }, { ip: "203.0.113.56" }),
    );
    expect(newCode.status).toBe(200);

    const sessions = await prisma.session.findMany({ where: { teamId: team.id } });
    expect(sessions).toHaveLength(1);

    const audit = await prisma.auditLog.findMany({ where: { action: "team.code.reset" } });
    expect(audit).toHaveLength(1);
    expect(audit[0]?.actorId).toBe(admin.id);
    expect(JSON.stringify(audit[0]?.meta)).not.toContain("TEAM-4444");
    expect(JSON.stringify(audit[0]?.meta)).not.toContain(resetBody.teamCode);
  });
});

describe("authorization", () => {
  it("rejects unauthenticated requests to protected endpoints", async () => {
    const res = await me(getRequest("http://localhost:3000/api/me"));
    expect(res.status).toBe(401);
  });

  it("rejects non-admin staff from admin-only endpoints", async () => {
    const team = await createTeamWithCode("TEAM-5555");
    await createStaff("mentor@example.test", "Password123!", "marketing");
    const login = await staffLogin(
      jsonRequest("http://localhost:3000/api/auth/staff-login", {
        email: "mentor@example.test",
        password: "Password123!",
      }),
    );
    const token = (login.headers.get("set-cookie") ?? "").split(";")[0]?.split("=")[1] ?? "";

    const res = await resetCode(
      jsonRequest(
        "http://localhost:3000/api/admin/teams/reset-code",
        { teamId: team.id },
        { cookie: cookieHeader(token) },
      ),
    );
    expect(res.status).toBe(403);
  });

  it("rejects team sessions from admin-only endpoints", async () => {
    const team = await createTeamWithCode("TEAM-6666");
    const login = await teamLogin(
      jsonRequest("http://localhost:3000/api/auth/team-login", { code: "TEAM-6666" }),
    );
    const token = (login.headers.get("set-cookie") ?? "").split(";")[0]?.split("=")[1] ?? "";

    const res = await resetCode(
      jsonRequest(
        "http://localhost:3000/api/admin/teams/reset-code",
        { teamId: team.id },
        { cookie: cookieHeader(token) },
      ),
    );
    expect(res.status).toBe(403);
  });
});
