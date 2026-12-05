import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { assertSafeDatabaseConnection } from "@/test/test-db";
import { hashPassword } from "@/lib/auth/password";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { GET as overviewGET } from "@/app/api/admin/overview/route";
import { GET as teamDetailGET } from "@/app/api/admin/teams/[teamId]/route";
import { GET as periodGET, POST as periodPOST } from "@/app/api/admin/submission-period/route";
import { GET as staffGET, POST as staffPOST } from "@/app/api/admin/staff/route";
import { POST as resetPasswordPOST } from "@/app/api/admin/staff/reset-password/route";

beforeEach(async () => {
  await assertSafeDatabaseConnection(async (sql) => prisma.$queryRawUnsafe(sql));
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_log", "import_runs", "github_deliveries", "github_checks", "scores", "ranking_publication", "submission_period", "deliverable_files", "submissions", "sessions", "participants", "teams", "staff_users" RESTART IDENTITY CASCADE',
  );
});
afterAll(async () => { await prisma.$disconnect(); });

async function mkTeam(name: string) {
  return prisma.team.create({ data: { name, nameKey: name.toLowerCase(), codeDigest: createHash("sha256").update(name).digest("hex") } });
}
async function mkStaff(role: "admin"|"business"|"marketing"|"technical", n=1) {
  return prisma.staffUser.create({ data: { email: `${role}${n}@example.test`, name: `${role}-${n}`, passwordHash: await hashPassword("Password123!"), role, active: true } });
}
async function sessionCookie(staffId: string, role: "admin"|"business"|"marketing"|"technical") {
  const { token } = await createSession({ type: "staff", staffId, role });
  return `${SESSION_COOKIE_NAME}=${token}`;
}
function req(url: string, init?: { method?: string; body?: unknown; cookie?: string; origin?: string }) {
  const headers: Record<string, string> = {};
  if (init?.cookie) headers.cookie = init.cookie;
  if (init?.body !== undefined) headers["content-type"] = "application/json";
  if (init?.origin) { headers.origin = init.origin; headers["sec-fetch-site"] = "same-origin"; }
  return new NextRequest(url, { method: init?.method ?? "GET", headers, body: init?.body !== undefined ? JSON.stringify(init.body) : undefined });
}

describe("admin dashboard admin-only access", () => {
  it("rejects unauthenticated requests", async () => {
    const res = await overviewGET(req("http://localhost/api/admin/overview"));
    expect(res.status).toBe(401);
  });

  it("rejects non-admin staff", async () => {
    const mentor = await mkStaff("business", 1);
    const cookie = await sessionCookie(mentor.id, "business");
    const res = await overviewGET(req("http://localhost/api/admin/overview", { cookie }));
    expect(res.status).toBe(403);
  });

  it("allows admin", async () => {
    const admin = await mkStaff("admin", 1);
    const cookie = await sessionCookie(admin.id, "admin");
    const res = await overviewGET(req("http://localhost/api/admin/overview", { cookie }));
    expect(res.status).toBe(200);
  });
});

describe("submission period management", () => {
  it("returns period status and updates period (admin only)", async () => {
    const admin = await mkStaff("admin", 1);
    const cookie = await sessionCookie(admin.id, "admin");

    const getRes = await periodGET(req("http://localhost/api/admin/submission-period", { cookie }));
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json() as { period: { state: string } };
    expect(getBody.period.state).toBe("not_configured");

    const bad = await periodPOST(req("http://localhost/api/admin/submission-period", { method: "POST", cookie, origin: "http://localhost", body: { opensAt: "2026-01-02T10:00:00Z", closesAt: "2026-01-01T10:00:00Z", activated: false } }));
    expect(bad.status).toBe(400);

    const ok = await periodPOST(req("http://localhost/api/admin/submission-period", { method: "POST", cookie, origin: "http://localhost", body: { opensAt: "2026-01-01T10:00:00Z", closesAt: "2026-01-02T10:00:00Z", activated: true } }));
    expect(ok.status).toBe(200);
    const body = await ok.json() as { period: { activated: boolean; configured: boolean; state: string } };
    expect(body.period.activated).toBe(true);
    expect(body.period.configured).toBe(true);
    // state depends on now; with these dates in past it should be closed
    expect(["closed", "open", "upcoming"]).toContain(body.period.state);

    const row = await prisma.submissionPeriod.findUnique({ where: { id: 1 } });
    expect(row?.updatedBy).toBe(admin.id);
  });

  it("rejects non-admin period update", async () => {
    const mentor = await mkStaff("marketing", 1);
    const cookie = await sessionCookie(mentor.id, "marketing");
    const res = await periodPOST(req("http://localhost/api/admin/submission-period", { method: "POST", cookie, origin: "http://localhost", body: { opensAt: null, closesAt: null, activated: false } }));
    expect(res.status).toBe(403);
  });
});

describe("mentor management", () => {
  it("lists staff without password hashes and creates mentor account", async () => {
    const admin = await mkStaff("admin", 1);
    const cookie = await sessionCookie(admin.id, "admin");

    const listRes = await staffGET(req("http://localhost/api/admin/staff", { cookie }));
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json() as { staff: Array<Record<string, unknown>> };
    expect(listBody.staff[0]).not.toHaveProperty("passwordHash");

    const createRes = await staffPOST(req("http://localhost/api/admin/staff", { method: "POST", cookie, origin: "http://localhost", body: { name: "Biz Mentor", email: "biz-new@example.test", role: "business" } }));
    expect(createRes.status).toBe(201);
    const createBody = await createRes.json() as { staff: Record<string, unknown>; temporaryPassword: string };
    expect(createBody.staff.role).toBe("business");
    expect(typeof createBody.temporaryPassword).toBe("string");
    expect(createBody.staff).not.toHaveProperty("passwordHash");

    const db = await prisma.staffUser.findUnique({ where: { email: "biz-new@example.test" } });
    expect(db?.passwordHash).toBeTruthy();
    expect(db?.passwordHash).not.toContain(createBody.temporaryPassword);
  });

  it("rejects invalid/duplicate staff creation", async () => {
    const admin = await mkStaff("admin", 1);
    const cookie = await sessionCookie(admin.id, "admin");
    const bad = await staffPOST(req("http://localhost/api/admin/staff", { method: "POST", cookie, origin: "http://localhost", body: { name: "X", email: "x@example.test", role: "nope" } }));
    expect(bad.status).toBe(400);

    await staffPOST(req("http://localhost/api/admin/staff", { method: "POST", cookie, origin: "http://localhost", body: { name: "Biz", email: "dup@example.test", role: "business" } }));
    const dup = await staffPOST(req("http://localhost/api/admin/staff", { method: "POST", cookie, origin: "http://localhost", body: { name: "Biz2", email: "dup@example.test", role: "marketing" } }));
    expect(dup.status).toBe(409);
  });

  it("resets mentor password and revokes sessions (admin only)", async () => {
    const admin = await mkStaff("admin", 1);
    const mentor = await mkStaff("technical", 1);
    await createSession({ type: "staff", staffId: mentor.id, role: "technical" });
    const cookie = await sessionCookie(admin.id, "admin");

    const res = await resetPasswordPOST(req("http://localhost/api/admin/staff/reset-password", { method: "POST", cookie, origin: "http://localhost", body: { staffId: mentor.id } }));
    expect(res.status).toBe(200);
    const body = await res.json() as { temporaryPassword: string; staffId: string };
    expect(typeof body.temporaryPassword).toBe("string");
    expect(body).not.toHaveProperty("passwordHash");

    const sessions = await prisma.session.findMany({ where: { staffId: mentor.id } });
    expect(sessions).toHaveLength(0);

    const nonAdmin = await mkStaff("business", 2);
    const nonAdminCookie = await sessionCookie(nonAdmin.id, "business");
    const denied = await resetPasswordPOST(req("http://localhost/api/admin/staff/reset-password", { method: "POST", cookie: nonAdminCookie, origin: "http://localhost", body: { staffId: mentor.id } }));
    expect(denied.status).toBe(403);
  });
});

describe("overview stats and evaluation overview", () => {
  it("returns dashboard stats, submission completion, github summary, and evaluation progress", async () => {
    const admin = await mkStaff("admin", 1);
    const biz = await mkStaff("business", 1);
    const mkt = await mkStaff("marketing", 1);
    const tech = await mkStaff("technical", 1);
    const cookie = await sessionCookie(admin.id, "admin");

    const t1 = await mkTeam("Alpha");
    const t2 = await mkTeam("Beta");
    await mkTeam("Gamma"); // no submission

    await prisma.submission.create({ data: { teamId: t1.id, githubUrl: "https://github.com/example/a", designUrl: "https://figma.com/a" } });
    await prisma.deliverableFile.createMany({ data: [
      { teamId: t1.id, kind: "marketing", originalFilename: "m.pdf", storageKey: "k1", sizeBytes: 100, sha256: "a".repeat(64), mime: "application/pdf", status: "active" },
      { teamId: t1.id, kind: "business", originalFilename: "b.pdf", storageKey: "k2", sizeBytes: 100, sha256: "b".repeat(64), mime: "application/pdf", status: "active" },
      { teamId: t1.id, kind: "evidence", originalFilename: "e.pdf", storageKey: "k3", sizeBytes: 100, sha256: "c".repeat(64), mime: "application/pdf", status: "active" },
    ]});
    await prisma.submission.create({ data: { teamId: t2.id, githubUrl: "https://github.com/example/b", designUrl: null } });

    await prisma.githubCheck.create({ data: { teamId: t1.id, status: "verified", details: {} } });
    await prisma.githubCheck.create({ data: { teamId: t2.id, status: "post_deadline_changes", details: {} } });

    await prisma.score.create({ data: { teamId: t1.id, criterion: "business", points: 40, evaluatorId: biz.id, evaluatorRole: "business" } });
    await prisma.score.create({ data: { teamId: t1.id, criterion: "validation", points: 4, evaluatorId: biz.id, evaluatorRole: "business" } });
    await prisma.score.create({ data: { teamId: t1.id, criterion: "marketing", points: 18, evaluatorId: mkt.id, evaluatorRole: "marketing" } });
    await prisma.score.create({ data: { teamId: t1.id, criterion: "technical", points: 20, evaluatorId: tech.id, evaluatorRole: "technical" } });

    const res = await overviewGET(req("http://localhost/api/admin/overview", { cookie }));
    expect(res.status).toBe(200);
    const body = await res.json() as { overview: { totalTeams: number; submissions: { fullySubmitted: number; any: number; notSubmitted: number }; github: Record<string, number>; evaluation: { fullyEvaluated: number; notEvaluated: number }; teams: Array<{ name: string; total: number; scoredCount: number; business: number | null }> } };
    expect(body.overview.totalTeams).toBe(3);
    expect(body.overview.submissions.fullySubmitted).toBe(1);
    expect(body.overview.submissions.any).toBe(2);
    expect(body.overview.submissions.notSubmitted).toBe(1);
    expect(body.overview.github.verified).toBe(1);
    expect(body.overview.github.post_deadline_changes).toBe(1);
    expect(body.overview.github.no_check).toBe(1);
    expect(body.overview.evaluation.fullyEvaluated).toBe(1);
    expect(body.overview.evaluation.notEvaluated).toBe(2);
    const alpha = body.overview.teams.find((t) => t.name === "Alpha");
    expect(alpha?.total).toBe(82);
    expect(alpha?.scoredCount).toBe(4);
    expect(alpha?.business).toBe(40);
  });
});

describe("admin dashboard submission completeness with optional evidence", () => {
  it("counts a team as fully submitted without the optional evidence PDF", async () => {
    const admin = await mkStaff("admin", 1);
    const cookie = await sessionCookie(admin.id, "admin");

    const full = await mkTeam("Full");
    const missingMandatory = await mkTeam("MissingMandatory");
    const evidenceOnly = await mkTeam("EvidenceOnly");

    await prisma.submission.create({ data: { teamId: full.id, githubUrl: "https://github.com/example/full", designUrl: "https://figma.com/full" } });
    await prisma.deliverableFile.createMany({ data: [
      { teamId: full.id, kind: "marketing", originalFilename: "m.pdf", storageKey: "full/m", sizeBytes: 100, sha256: "a".repeat(64), mime: "application/pdf", status: "active" },
      { teamId: full.id, kind: "business", originalFilename: "b.pdf", storageKey: "full/b", sizeBytes: 100, sha256: "b".repeat(64), mime: "application/pdf", status: "active" },
    ]});

    await prisma.submission.create({ data: { teamId: missingMandatory.id, githubUrl: "https://github.com/example/missing", designUrl: "https://figma.com/missing" } });
    await prisma.deliverableFile.create({ data: { teamId: missingMandatory.id, kind: "marketing", originalFilename: "m.pdf", storageKey: "missing/m", sizeBytes: 100, sha256: "c".repeat(64), mime: "application/pdf", status: "active" } });

    await prisma.deliverableFile.create({ data: { teamId: evidenceOnly.id, kind: "evidence", originalFilename: "e.pdf", storageKey: "evidence/e", sizeBytes: 100, sha256: "d".repeat(64), mime: "application/pdf", status: "active" } });

    const res = await overviewGET(req("http://localhost/api/admin/overview", { cookie }));
    expect(res.status).toBe(200);
    const body = await res.json() as { overview: { totalTeams: number; submissions: { fullySubmitted: number; any: number; notSubmitted: number } } };

    expect(body.overview.totalTeams).toBe(3);
    expect(body.overview.submissions.fullySubmitted).toBe(1);
    expect(body.overview.submissions.any).toBe(3);
    expect(body.overview.submissions.notSubmitted).toBe(0);
  });

  it("exposes completeness in the admin team detail without requiring evidence", async () => {
    const admin = await mkStaff("admin", 1);
    const cookie = await sessionCookie(admin.id, "admin");

    const team = await mkTeam("Detail");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/example/detail", designUrl: "https://figma.com/detail" } });
    await prisma.deliverableFile.createMany({ data: [
      { teamId: team.id, kind: "marketing", originalFilename: "m.pdf", storageKey: "detail/m", sizeBytes: 100, sha256: "1".repeat(64), mime: "application/pdf", status: "active" },
      { teamId: team.id, kind: "business", originalFilename: "b.pdf", storageKey: "detail/b", sizeBytes: 100, sha256: "2".repeat(64), mime: "application/pdf", status: "active" },
    ]});

    const res = await teamDetailGET(
      req(`http://localhost/api/admin/teams/${team.id}`, { cookie }),
      { params: Promise.resolve({ teamId: team.id }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json() as {
      team: {
        completeness: { complete: boolean; mandatoryDone: number; mandatoryTotal: number; evidenceSubmitted: boolean };
        deliverableFiles: { marketing: { originalFilename: string } | null; business: { originalFilename: string } | null; evidence: unknown | null };
      };
    };
    expect(body.team.completeness).toEqual({ complete: true, mandatoryDone: 4, mandatoryTotal: 4, evidenceSubmitted: false });
    expect(body.team.deliverableFiles.marketing?.originalFilename).toBe("m.pdf");
    expect(body.team.deliverableFiles.business?.originalFilename).toBe("b.pdf");
    expect(body.team.deliverableFiles.evidence).toBeNull();
  });

  it("remains fully submitted when the optional evidence PDF is present", async () => {
    const admin = await mkStaff("admin", 1);
    const cookie = await sessionCookie(admin.id, "admin");

    const team = await mkTeam("FullWithEvidence");
    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/example/full", designUrl: "https://figma.com/full" } });
    await prisma.deliverableFile.createMany({ data: [
      { teamId: team.id, kind: "marketing", originalFilename: "m.pdf", storageKey: "team/m", sizeBytes: 100, sha256: "e".repeat(64), mime: "application/pdf", status: "active" },
      { teamId: team.id, kind: "business", originalFilename: "b.pdf", storageKey: "team/b", sizeBytes: 100, sha256: "f".repeat(64), mime: "application/pdf", status: "active" },
      { teamId: team.id, kind: "evidence", originalFilename: "e.pdf", storageKey: "team/e", sizeBytes: 100, sha256: "0".repeat(64), mime: "application/pdf", status: "active" },
    ]});

    const res = await overviewGET(req("http://localhost/api/admin/overview", { cookie }));
    expect(res.status).toBe(200);
    const body = await res.json() as { overview: { submissions: { fullySubmitted: number; any: number } } };
    expect(body.overview.submissions.fullySubmitted).toBe(1);
    expect(body.overview.submissions.any).toBe(1);
  });
});
