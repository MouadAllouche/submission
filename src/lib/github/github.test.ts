import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createHmac, generateKeyPairSync } from "node:crypto";
import { prisma } from "@/lib/db";
import { assertSafeDatabaseConnection } from "@/test/test-db";
import { parseGithubRepoUrl } from "./repo";
import { verifyGithubWebhookSignature } from "./signature";
import { classifyActivityAgainstClosing } from "./verify";
import { handleGithubWebhook } from "./webhook";
import { verifyTeamGithubRepository } from "./verify";
import { hashPassword } from "@/lib/auth/password";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { POST as verifyRoute } from "@/app/api/admin/github/verify/route";
import { POST as reviewRoute } from "@/app/api/admin/github/review/route";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PRIVATE_KEY_PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

function sign(secret: string, body: string) {
  return "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
}

async function createTeam(name: string) {
  const { createHash } = await import("node:crypto");
  return prisma.team.create({
    data: { name, nameKey: name.toLowerCase(), codeDigest: createHash("sha256").update(`gh:${name}:${Math.random()}`).digest("hex") },
  });
}
async function createStaff(role: "admin" | "business" | "marketing" | "technical") {
  return prisma.staffUser.create({
    data: { email: `${role}-${Math.random()}@example.test`, name: role, passwordHash: await hashPassword("Password123!"), role, active: true },
  });
}
function cookie(token: string) { return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`; }

function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } });
}

function mockGithubFetch(handlers: Record<string, (url: URL, init?: RequestInit) => Response | Promise<Response>>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
    if (url.origin !== "https://api.github.com") throw new Error("unexpected origin");
    const key = `${init?.method ?? "GET"} ${url.pathname}`;
    const handler = handlers[key] ?? handlers[`GET ${url.pathname}`];
    if (!handler) return jsonResponse({ message: `no mock for ${key}` }, 404);
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

async function setPeriod(closesAt: Date | null, activated = true) {
  const opensAt = closesAt ? new Date(closesAt.getTime() - 2 * 60 * 60 * 1000) : null;
  await prisma.submissionPeriod.upsert({
    where: { id: 1 },
    update: { opensAt, closesAt, activated, timezone: "Africa/Algiers" },
    create: { id: 1, opensAt, closesAt, activated, timezone: "Africa/Algiers" },
  });
}

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  process.env.TEAM_CODE_HMAC_KEY = "test-team-code-hmac-key";
  process.env.SESSION_SECRET = "test-session-secret";
  process.env.GITHUB_APP_ID = "12345";
  process.env.GITHUB_APP_PRIVATE_KEY = PRIVATE_KEY_PEM;
  process.env.GITHUB_WEBHOOK_SECRET = "webhook-secret";
  process.env.GITHUB_APP_SLUG = "kodikos-app";
  await assertSafeDatabaseConnection(async (sql) => prisma.$queryRawUnsafe(sql));
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_log", "import_runs", "github_deliveries", "github_checks", "scores", "ranking_publication", "submission_period", "deliverable_files", "submissions", "sessions", "participants", "teams", "staff_users" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => { await prisma.$disconnect(); });

describe("repo parsing / identity validation", () => {
  it("accepts valid github repo URLs and rejects invalid/unsafe ones", () => {
    expect(parseGithubRepoUrl("https://github.com/Owner/Repo")).toEqual({ owner: "Owner", repo: "Repo", canonicalUrl: "https://github.com/Owner/Repo" });
    expect(parseGithubRepoUrl("https://github.com/Owner/Repo.git")).toEqual({ owner: "Owner", repo: "Repo", canonicalUrl: "https://github.com/Owner/Repo" });
    expect(parseGithubRepoUrl("https://evil.com/Owner/Repo")).toBeNull();
    expect(parseGithubRepoUrl("file:///etc/passwd")).toBeNull();
    expect(parseGithubRepoUrl("https://user@github.com/Owner/Repo")).toBeNull();
    expect(parseGithubRepoUrl("https://github.com/Owner")).toBeNull();
    expect(parseGithubRepoUrl("https://github.com/../Repo")).toBeNull();
  });
});

describe("webhook signature", () => {
  it("accepts valid signature and rejects invalid/missing/tampered", () => {
    const body = new TextEncoder().encode('{"ok":true}');
    const good = sign("webhook-secret", '{"ok":true}');
    expect(verifyGithubWebhookSignature({ secret: "webhook-secret", body, signatureHeader: good })).toBe(true);
    expect(verifyGithubWebhookSignature({ secret: "webhook-secret", body, signatureHeader: "sha256=bad" })).toBe(false);
    expect(verifyGithubWebhookSignature({ secret: "webhook-secret", body, signatureHeader: null })).toBe(false);
    const tampered = new TextEncoder().encode('{"ok":false}');
    expect(verifyGithubWebhookSignature({ secret: "webhook-secret", body: tampered, signatureHeader: good })).toBe(false);
  });
});

describe("activity classification", () => {
  it("classifies before/at/after closing and invalid timestamps", () => {
    const closing = "2026-05-01T12:00:00Z";
    const res = classifyActivityAgainstClosing([
      { id: 1, before: "a", after: "b", ref: "refs/heads/main", timestamp: "2026-05-01T11:59:59Z", activityType: "push", actorLogin: "u" },
      { id: 2, before: "b", after: "c", ref: "refs/heads/main", timestamp: "2026-05-01T12:00:00Z", activityType: "push", actorLogin: "u" },
      { id: 3, before: "c", after: "d", ref: "refs/heads/main", timestamp: "2026-05-01T12:00:01Z", activityType: "push", actorLogin: "u" },
      { id: 4, before: "d", after: "e", ref: "refs/heads/main", timestamp: "not-a-date", activityType: "push", actorLogin: "u" },
    ], closing);
    expect(res.beforeOrAtDeadline.map((i) => i.id)).toEqual([1, 2]);
    expect(res.postDeadline.map((i) => i.id)).toEqual([3]);
    expect(res.invalidTimestamps.map((i) => i.id)).toEqual([4]);
  });
});

describe("webhook handling", () => {
  it("stores delivery, dedupes duplicates, and rejects invalid signature", async () => {
    const team = await createTeam("Alpha");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/Org/Repo", designUrl: "https://figma.com/x" } });
    const closing = new Date("2026-05-01T12:00:00Z");
    await setPeriod(closing, true);

    mockGithubFetch({
      "GET /repos/Org/Repo/installation": () => jsonResponse({ id: 77, account: { login: "Org", type: "Organization" }, repository_selection: "selected" }),
      "POST /app/installations/77/access_tokens": () => jsonResponse({ token: "inst-token", expires_at: "2099-01-01T00:00:00Z" }),
      "GET /installation/repositories": () => jsonResponse({ repositories: [{ id: 1, full_name: "Org/Repo", name: "Repo", owner: { login: "Org" }, private: true, archived: false, pushed_at: null, default_branch: "main" }] }),
      "GET /repos/Org/Repo": () => jsonResponse({ id: 1, full_name: "Org/Repo", name: "Repo", private: true, archived: false, default_branch: "main", pushed_at: null, html_url: "https://github.com/Org/Repo", owner: { login: "Org" } }),
      "GET /repos/Org/Repo/commits/main": () => jsonResponse({ sha: "abc123" }),
      "GET /repos/Org/Repo/activity": () => jsonResponse([{ id: 10, before: "a", after: "abc123", ref: "refs/heads/main", timestamp: "2026-05-01T11:00:00Z", activity_type: "push", actor: { login: "u" } }]),
    });

    const payload = JSON.stringify({ repository: { full_name: "Org/Repo", name: "Repo", owner: { login: "Org" } } });
    const bad = await handleGithubWebhook({
      body: new TextEncoder().encode(payload),
      signatureHeader: "sha256=bad",
      deliveryId: "d1",
      event: "push",
    });
    expect(bad.status).toBe(401);
    expect(await prisma.githubDelivery.count()).toBe(0);

    const ok = await handleGithubWebhook({
      body: new TextEncoder().encode(payload),
      signatureHeader: sign("webhook-secret", payload),
      deliveryId: "d1",
      event: "push",
    });
    expect(ok.status).toBe(200);
    expect(ok.duplicate).not.toBe(true);

    const dup = await handleGithubWebhook({
      body: new TextEncoder().encode(payload),
      signatureHeader: sign("webhook-secret", payload),
      deliveryId: "d1",
      event: "push",
    });
    expect(dup.status).toBe(200);
    expect(dup.duplicate).toBe(true);
    expect(await prisma.githubDelivery.count()).toBe(1);
    expect(await prisma.githubCheck.count()).toBe(1);
  });

  it("rejects missing signature, tampered body, unknown event, and oversized payload", async () => {
    const payload = JSON.stringify({ repository: { full_name: "Org/Repo" } });
    const missingSig = await handleGithubWebhook({ body: new TextEncoder().encode(payload), signatureHeader: null, deliveryId: "d2", event: "push" });
    expect(missingSig.status).toBe(401);

    const tampered = await handleGithubWebhook({ body: new TextEncoder().encode('{"repository":{"full_name":"Org/Other"}}'), signatureHeader: sign("webhook-secret", payload), deliveryId: "d3", event: "push" });
    expect(tampered.status).toBe(401);

    const unknown = await handleGithubWebhook({ body: new TextEncoder().encode(payload), signatureHeader: sign("webhook-secret", payload), deliveryId: "d4", event: "issues" });
    expect(unknown.status).toBe(202);

    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    const oversized = await handleGithubWebhook({ body: big, signatureHeader: "sha256=x", deliveryId: "d5", event: "push" });
    expect(oversized.status).toBe(413);
  });

  it("handles delayed delivery by recording the event and verification can still use activity timestamps", async () => {
    const team = await createTeam("Alpha");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/Org/Repo" } });
    const closing = new Date("2026-05-01T12:00:00Z");
    await setPeriod(closing, true);

    mockGithubFetch({
      "GET /repos/Org/Repo/installation": () => jsonResponse({ id: 77, account: { login: "Org" } }),
      "POST /app/installations/77/access_tokens": () => jsonResponse({ token: "inst-token", expires_at: "2099-01-01T00:00:00Z" }),
      "GET /installation/repositories": () => jsonResponse({ repositories: [{ id: 1, full_name: "Org/Repo", name: "Repo", owner: { login: "Org" }, private: false, archived: false, pushed_at: null, default_branch: "main" }] }),
      "GET /repos/Org/Repo": () => jsonResponse({ id: 1, full_name: "Org/Repo", name: "Repo", private: false, archived: false, default_branch: "main", pushed_at: null, html_url: "https://github.com/Org/Repo", owner: { login: "Org" } }),
      "GET /repos/Org/Repo/commits/main": () => jsonResponse({ sha: "preclose" }),
      "GET /repos/Org/Repo/activity": () => jsonResponse([{ id: 10, before: "a", after: "preclose", ref: "refs/heads/main", timestamp: "2026-05-01T11:59:59Z", activity_type: "push", actor: { login: "u" } }]),
    });

    const payload = JSON.stringify({ repository: { full_name: "Org/Repo", name: "Repo", owner: { login: "Org" } } });
    const res = await handleGithubWebhook({ body: new TextEncoder().encode(payload), signatureHeader: sign("webhook-secret", payload), deliveryId: "late-1", event: "push" });
    expect(res.ok).toBe(true);
    const check = await prisma.githubCheck.findFirst({ where: { teamId: team.id }, orderBy: { checkedAt: "desc" } });
    expect(check?.status).toBe("verified");
  });
});

describe("verification outcomes", () => {
  it("marks pre-closing activity as verified (after closing) and post-deadline as post_deadline_changes", async () => {
    const team = await createTeam("Alpha");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/Org/Repo" } });
    const closing = new Date("2026-05-01T12:00:00Z");
    await setPeriod(closing, true);

    mockGithubFetch({
      "GET /repos/Org/Repo/installation": () => jsonResponse({ id: 77, account: { login: "Org" } }),
      "POST /app/installations/77/access_tokens": () => jsonResponse({ token: "inst-token", expires_at: "2099-01-01T00:00:00Z" }),
      "GET /installation/repositories": () => jsonResponse({ repositories: [{ id: 1, full_name: "Org/Repo", name: "Repo", owner: { login: "Org" }, private: false, archived: false, pushed_at: null, default_branch: "main" }] }),
      "GET /repos/Org/Repo": () => jsonResponse({ id: 1, full_name: "Org/Repo", name: "Repo", private: false, archived: false, default_branch: "main", pushed_at: null, html_url: "https://github.com/Org/Repo", owner: { login: "Org" } }),
      "GET /repos/Org/Repo/commits/main": () => jsonResponse({ sha: "aftersha" }),
      "GET /repos/Org/Repo/activity": () => jsonResponse([
        { id: 11, before: "b", after: "aftersha", ref: "refs/heads/main", timestamp: "2026-05-01T12:00:01Z", activity_type: "push", actor: { login: "u" } },
        { id: 10, before: "a", after: "b", ref: "refs/heads/main", timestamp: "2026-05-01T11:00:00Z", activity_type: "push", actor: { login: "u" } },
      ]),
    });

    const outcome = await verifyTeamGithubRepository({ teamId: team.id });
    expect(outcome.status).toBe("post_deadline_changes");
    expect(outcome.postDeadlineActivity.length).toBe(1);

    // Pre-closing only
    mockGithubFetch({
      "GET /repos/Org/Repo/installation": () => jsonResponse({ id: 77, account: { login: "Org" } }),
      "POST /app/installations/77/access_tokens": () => jsonResponse({ token: "inst-token", expires_at: "2099-01-01T00:00:00Z" }),
      "GET /installation/repositories": () => jsonResponse({ repositories: [{ id: 1, full_name: "Org/Repo", name: "Repo", owner: { login: "Org" }, private: false, archived: false, pushed_at: null, default_branch: "main" }] }),
      "GET /repos/Org/Repo": () => jsonResponse({ id: 1, full_name: "Org/Repo", name: "Repo", private: false, archived: false, default_branch: "main", pushed_at: null, html_url: "https://github.com/Org/Repo", owner: { login: "Org" } }),
      "GET /repos/Org/Repo/commits/main": () => jsonResponse({ sha: "aftersha" }),
      "GET /repos/Org/Repo/activity": () => jsonResponse([
        { id: 10, before: "a", after: "b", ref: "refs/heads/main", timestamp: "2026-05-01T12:00:00Z", activity_type: "push", actor: { login: "u" } },
      ]),
    });
    const ok = await verifyTeamGithubRepository({ teamId: team.id });
    expect(ok.status).toBe("verified");
  });

  it("returns inconclusive for missing installation, repo not in installation, private repo no access, API errors, and missing config", async () => {
    const team = await createTeam("Alpha");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/Org/PrivateRepo" } });
    await setPeriod(new Date("2026-05-01T12:00:00Z"), true);

    // missing installation
    mockGithubFetch({
      "GET /repos/Org/PrivateRepo/installation": () => jsonResponse({ message: "Not Found" }, 404),
    });
    const missing = await verifyTeamGithubRepository({ teamId: team.id });
    expect(missing.status).toBe("inconclusive");
    expect(missing.reason.toLowerCase()).toContain("not installed");

    // repo not included
    mockGithubFetch({
      "GET /repos/Org/PrivateRepo/installation": () => jsonResponse({ id: 77, account: { login: "Org" } }),
      "POST /app/installations/77/access_tokens": () => jsonResponse({ token: "inst-token", expires_at: "2099-01-01T00:00:00Z" }),
      "GET /installation/repositories": () => jsonResponse({ repositories: [{ id: 2, full_name: "Org/Other", name: "Other", owner: { login: "Org" }, private: true, archived: false, pushed_at: null, default_branch: "main" }] }),
    });
    const notIncluded = await verifyTeamGithubRepository({ teamId: team.id });
    expect(notIncluded.status).toBe("inconclusive");
    expect(notIncluded.reason.toLowerCase()).toContain("does not include");

    // API 403 / 429 / 5xx
    for (const status of [403, 429, 500]) {
      mockGithubFetch({
        "GET /repos/Org/PrivateRepo/installation": () => jsonResponse({ message: "err" }, status),
      });
      const out = await verifyTeamGithubRepository({ teamId: team.id });
      expect(out.status).toBe("inconclusive");
    }

    // missing config
    delete process.env.GITHUB_APP_ID;
    const noCfg = await verifyTeamGithubRepository({ teamId: team.id });
    expect(noCfg.status).toBe("inconclusive");
    expect(noCfg.reason.toLowerCase()).toContain("not configured");
  });

  it("handles removed installation / changed repo as inconclusive (no penalty)", async () => {
    const team = await createTeam("Alpha");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/Org/Repo" } });
    await setPeriod(new Date("2026-05-01T12:00:00Z"), true);

    // installation removed => 404 installation lookup
    mockGithubFetch({
      "GET /repos/Org/Repo/installation": () => jsonResponse({ message: "Not Found" }, 404),
    });
    const out = await verifyTeamGithubRepository({ teamId: team.id });
    expect(out.status).toBe("inconclusive");
  });

  it("marks repo 404 after installation access as failed (definitive unavailable repo)", async () => {
    const team = await createTeam("Alpha");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/Org/Repo" } });
    await setPeriod(new Date("2026-05-01T12:00:00Z"), true);

    mockGithubFetch({
      "GET /repos/Org/Repo/installation": () => jsonResponse({ id: 77, account: { login: "Org" } }),
      "POST /app/installations/77/access_tokens": () => jsonResponse({ token: "inst-token", expires_at: "2099-01-01T00:00:00Z" }),
      "GET /installation/repositories": () => jsonResponse({ repositories: [{ id: 1, full_name: "Org/Repo", name: "Repo", owner: { login: "Org" }, private: false, archived: false, pushed_at: null, default_branch: "main" }] }),
      "GET /repos/Org/Repo": () => jsonResponse({ message: "Not Found" }, 404),
    });
    const out = await verifyTeamGithubRepository({ teamId: team.id });
    expect(out.status).toBe("failed");
  });
});

describe("admin review / permissions / audit", () => {
  it("allows admin manual verify and review, audits actions, rejects staff/mentor/team/unauth", async () => {
    const team = await createTeam("Alpha");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/Org/Repo" } });
    await setPeriod(new Date("2026-05-01T12:00:00Z"), true);

    mockGithubFetch({
      "GET /repos/Org/Repo/installation": () => jsonResponse({ id: 77, account: { login: "Org" } }),
      "POST /app/installations/77/access_tokens": () => jsonResponse({ token: "inst-token", expires_at: "2099-01-01T00:00:00Z" }),
      "GET /installation/repositories": () => jsonResponse({ repositories: [{ id: 1, full_name: "Org/Repo", name: "Repo", owner: { login: "Org" }, private: false, archived: false, pushed_at: null, default_branch: "main" }] }),
      "GET /repos/Org/Repo": () => jsonResponse({ id: 1, full_name: "Org/Repo", name: "Repo", private: false, archived: false, default_branch: "main", pushed_at: null, html_url: "https://github.com/Org/Repo", owner: { login: "Org" } }),
      "GET /repos/Org/Repo/commits/main": () => jsonResponse({ sha: "abc" }),
      "GET /repos/Org/Repo/activity": () => jsonResponse([{ id: 10, before: "a", after: "abc", ref: "refs/heads/main", timestamp: "2026-05-01T11:00:00Z", activity_type: "push", actor: { login: "u" } }]),
    });

    const admin = await createStaff("admin");
    const adminSession = await createSession({ type: "staff", staffId: admin.id, role: "admin" });
    const mentor = await createStaff("technical");
    const mentorSession = await createSession({ type: "staff", staffId: mentor.id, role: "technical" });
    const teamSession = await createSession({ type: "team", teamId: team.id });

    const mk = (path: string, token?: string, body?: unknown) => new NextRequest(`http://localhost:3000${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", "sec-fetch-site": "same-origin", ...(token ? { cookie: cookie(token) } : {}) },
      body: JSON.stringify(body ?? {}),
    });

    // unauth
    expect((await verifyRoute(mk("/api/admin/github/verify", undefined, { teamId: team.id }))).status).toBe(401);
    // mentor forbidden
    expect((await verifyRoute(mk("/api/admin/github/verify", mentorSession.token, { teamId: team.id }))).status).toBe(403);
    // team forbidden
    expect((await verifyRoute(mk("/api/admin/github/verify", teamSession.token, { teamId: team.id }))).status).toBe(403);

    const ok = await verifyRoute(mk("/api/admin/github/verify", adminSession.token, { teamId: team.id }));
    expect(ok.status).toBe(200);

    const review = await reviewRoute(mk("/api/admin/github/review", adminSession.token, { teamId: team.id, status: "inconclusive", note: "Manual review: insufficient evidence" }));
    expect(review.status).toBe(200);

    const audits = await prisma.auditLog.findMany({ where: { action: { in: ["github.verify.manual", "github.review"] } }, orderBy: { createdAt: "asc" } });
    expect(audits.map((a) => a.action)).toEqual(["github.verify.manual", "github.review"]);
    expect(audits.every((a) => a.actorType === "staff" && a.actorId === admin.id)).toBe(true);
    // No secrets in meta
    const metaText = JSON.stringify(audits.map((a) => a.meta));
    expect(metaText).not.toContain("webhook-secret");
    expect(metaText).not.toContain(PRIVATE_KEY_PEM.slice(0, 30));
  });
});

describe("deadline edge cases", () => {
  it("treats delayed webhook for post-closing push as post_deadline_changes based on activity timestamp", async () => {
    const team = await createTeam("Alpha");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/Org/Repo" } });
    await setPeriod(new Date("2026-05-01T12:00:00Z"), true);

    mockGithubFetch({
      "GET /repos/Org/Repo/installation": () => jsonResponse({ id: 77, account: { login: "Org" } }),
      "POST /app/installations/77/access_tokens": () => jsonResponse({ token: "inst-token", expires_at: "2099-01-01T00:00:00Z" }),
      "GET /installation/repositories": () => jsonResponse({ repositories: [{ id: 1, full_name: "Org/Repo", name: "Repo", owner: { login: "Org" }, private: false, archived: false, pushed_at: null, default_branch: "main" }] }),
      "GET /repos/Org/Repo": () => jsonResponse({ id: 1, full_name: "Org/Repo", name: "Repo", private: false, archived: false, default_branch: "main", pushed_at: null, html_url: "https://github.com/Org/Repo", owner: { login: "Org" } }),
      "GET /repos/Org/Repo/commits/main": () => jsonResponse({ sha: "late" }),
      "GET /repos/Org/Repo/activity": () => jsonResponse([{ id: 99, before: "a", after: "late", ref: "refs/heads/main", timestamp: "2026-05-01T12:05:00Z", activity_type: "push", actor: { login: "u" } }]),
    });

    const payload = JSON.stringify({ repository: { full_name: "Org/Repo", name: "Repo", owner: { login: "Org" } } });
    const res = await handleGithubWebhook({ body: new TextEncoder().encode(payload), signatureHeader: sign("webhook-secret", payload), deliveryId: "late-post", event: "push" });
    expect(res.ok).toBe(true);
    const check = await prisma.githubCheck.findFirst({ where: { teamId: team.id }, orderBy: { checkedAt: "desc" } });
    expect(check?.status).toBe("post_deadline_changes");
  });

  it("returns inconclusive when metadata/coverage conflicts (pushed_at after closing but no activity evidence)", async () => {
    const team = await createTeam("Alpha");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/Org/Repo" } });
    await setPeriod(new Date("2026-05-01T12:00:00Z"), true);

    mockGithubFetch({
      "GET /repos/Org/Repo/installation": () => jsonResponse({ id: 77, account: { login: "Org" } }),
      "POST /app/installations/77/access_tokens": () => jsonResponse({ token: "inst-token", expires_at: "2099-01-01T00:00:00Z" }),
      "GET /installation/repositories": () => jsonResponse({ repositories: [{ id: 1, full_name: "Org/Repo", name: "Repo", owner: { login: "Org" }, private: false, archived: false, pushed_at: null, default_branch: "main" }] }),
      "GET /repos/Org/Repo": () => jsonResponse({ id: 1, full_name: "Org/Repo", name: "Repo", private: false, archived: false, default_branch: "main", pushed_at: "2026-05-01T12:10:00Z", html_url: "https://github.com/Org/Repo", owner: { login: "Org" } }),
      "GET /repos/Org/Repo/commits/main": () => jsonResponse({ sha: "abc" }),
      "GET /repos/Org/Repo/activity": () => jsonResponse([]),
    });

    const out = await verifyTeamGithubRepository({ teamId: team.id });
    expect(out.status).toBe("inconclusive");
  });
});
