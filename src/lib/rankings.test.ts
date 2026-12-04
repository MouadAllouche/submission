import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { assertSafeDatabaseConnection } from "@/test/test-db";
import { hashPassword } from "@/lib/auth/password";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { computeCompetitionRanks, getPublicLeaderboard, getRankingPublicationState, setRankingPublication } from "@/lib/rankings";
import { GET as pubGET, POST as pubPOST } from "@/app/api/admin/rankings/publication/route";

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

describe("ranking computation", () => {
  it("sorts by total desc and applies competition ranking for ties (1,1,3)", () => {
    const ranked = computeCompetitionRanks([
      { teamName: "A", total: 90 },
      { teamName: "B", total: 90 },
      { teamName: "C", total: 70 },
    ]);
    expect(ranked.map((r) => ({ teamName: r.teamName, rank: r.rank }))).toEqual([
      { teamName: "A", rank: 1 },
      { teamName: "B", rank: 1 },
      { teamName: "C", rank: 3 },
    ]);
  });

  it("returns public leaderboard rows with missing scores treated as zero and only approved fields", async () => {
    const t1 = await mkTeam("Alpha");
    await mkTeam("Beta");
    const biz = await mkStaff("business", 1);
    const mkt = await mkStaff("marketing", 1);
    const tech = await mkStaff("technical", 1);

    await prisma.score.createMany({ data: [
      { teamId: t1.id, criterion: "business", points: 50, evaluatorId: biz.id, evaluatorRole: "business" },
      { teamId: t1.id, criterion: "validation", points: 5, evaluatorId: biz.id, evaluatorRole: "business" },
      { teamId: t1.id, criterion: "marketing", points: 20, evaluatorId: mkt.id, evaluatorRole: "marketing" },
      { teamId: t1.id, criterion: "technical", points: 25, evaluatorId: tech.id, evaluatorRole: "technical" },
      // Beta has no scores -> zeros
    ]});

    const rows = await getPublicLeaderboard();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ rank: 1, teamName: "Alpha", business: 50, validation: 5, marketing: 20, technical: 25, total: 100 });
    expect(rows[1]).toEqual({ rank: 2, teamName: "Beta", business: 0, validation: 0, marketing: 0, technical: 0, total: 0 });

    // only approved public fields
    expect(Object.keys(rows[0]!).sort()).toEqual(["business", "marketing", "rank", "teamName", "technical", "total", "validation"]);
  });

  it("handles ties and missing criteria across teams", async () => {
    const t1 = await mkTeam("Alpha");
    const t2 = await mkTeam("Beta");
    await mkTeam("Gamma");
    const biz = await mkStaff("business", 1);
    await prisma.score.create({ data: { teamId: t1.id, criterion: "business", points: 10, evaluatorId: biz.id, evaluatorRole: "business" } });
    await prisma.score.create({ data: { teamId: t2.id, criterion: "business", points: 10, evaluatorId: biz.id, evaluatorRole: "business" } });
    // Gamma no scores
    const rows = await getPublicLeaderboard();
    const alpha = rows.find((r) => r.teamName === "Alpha");
    const beta = rows.find((r) => r.teamName === "Beta");
    const gamma = rows.find((r) => r.teamName === "Gamma");
    expect(alpha?.total).toBe(10);
    expect(beta?.total).toBe(10);
    expect(gamma?.total).toBe(0);
    expect(alpha?.rank).toBe(1);
    expect(beta?.rank).toBe(1);
    expect(gamma?.rank).toBe(3);
  });

  it("reflects latest saved scores when rankings are read", async () => {
    const team = await mkTeam("Alpha");
    const biz = await mkStaff("business", 1);
    await prisma.score.create({ data: { teamId: team.id, criterion: "business", points: 10, evaluatorId: biz.id, evaluatorRole: "business" } });
    let rows = await getPublicLeaderboard();
    expect(rows[0]?.total).toBe(10);

    await prisma.score.update({ where: { teamId_criterion: { teamId: team.id, criterion: "business" } }, data: { points: 45 } });
    rows = await getPublicLeaderboard();
    expect(rows[0]?.total).toBe(45);
  });
});

describe("ranking publication state and admin authorization", () => {
  it("is hidden by default and publish/unpublish toggles state", async () => {
    const admin = await mkStaff("admin", 1);
    const initial = await getRankingPublicationState();
    expect(initial.published).toBe(false);

    const published = await setRankingPublication({ published: true, adminStaffId: admin.id });
    expect(published.published).toBe(true);
    expect(published.publishedAt).toBeTruthy();

    const afterPublish = await getRankingPublicationState();
    expect(afterPublish.published).toBe(true);

    const unpublished = await setRankingPublication({ published: false, adminStaffId: admin.id });
    expect(unpublished.published).toBe(false);
    expect(unpublished.publishedAt).toBeNull();

    const afterUnpublish = await getRankingPublicationState();
    expect(afterUnpublish.published).toBe(false);
  });

  it("enforces admin-only publication API and allows admin toggle", async () => {
    const admin = await mkStaff("admin", 1);
    const mentor = await mkStaff("business", 1);

    const unauth = await pubGET(req("http://localhost/api/admin/rankings/publication"));
    expect(unauth.status).toBe(401);

    const mentorCookie = await sessionCookie(mentor.id, "business");
    const forbidden = await pubPOST(req("http://localhost/api/admin/rankings/publication", { method: "POST", cookie: mentorCookie, origin: "http://localhost", body: { published: true } }));
    expect(forbidden.status).toBe(403);

    const adminCookie = await sessionCookie(admin.id, "admin");
    const ok = await pubPOST(req("http://localhost/api/admin/rankings/publication", { method: "POST", cookie: adminCookie, origin: "http://localhost", body: { published: true } }));
    expect(ok.status).toBe(200);
    const body = await ok.json() as { publication: { published: boolean } };
    expect(body.publication.published).toBe(true);

    const ok2 = await pubPOST(req("http://localhost/api/admin/rankings/publication", { method: "POST", cookie: adminCookie, origin: "http://localhost", body: { published: false } }));
    expect(ok2.status).toBe(200);
    const body2 = await ok2.json() as { publication: { published: boolean } };
    expect(body2.publication.published).toBe(false);
  });
});
