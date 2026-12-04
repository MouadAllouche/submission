import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { assertSafeDatabaseConnection } from "@/test/test-db";
import { hashPassword } from "@/lib/auth/password";
import { computeTotal, getTeamScoreBreakdown, upsertScore, validateScorePoints } from "@/lib/scoring";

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
  return prisma.staffUser.create({ data: { email: `${role}${n}@example.test`, name: role, passwordHash: await hashPassword("Password123!"), role, active: true } });
}

describe("score validation", () => {
  it("enforces min/max boundaries per criterion", () => {
    expect(validateScorePoints("business", 0)).toBe(0);
    expect(validateScorePoints("business", 50)).toBe(50);
    expect(validateScorePoints("business", 51)).toBeNull();
    expect(validateScorePoints("business", -1)).toBeNull();
    expect(validateScorePoints("validation", 5)).toBe(5);
    expect(validateScorePoints("validation", 6)).toBeNull();
    expect(validateScorePoints("marketing", 20)).toBe(20);
    expect(validateScorePoints("marketing", 21)).toBeNull();
    expect(validateScorePoints("technical", 25)).toBe(25);
    expect(validateScorePoints("technical", 26)).toBeNull();
  });
  it("rejects invalid values", () => {
    expect(validateScorePoints("business", 1.5)).toBeNull();
    expect(validateScorePoints("business", "10" as unknown as number)).toBeNull();
    expect(validateScorePoints("business", NaN)).toBeNull();
  });
  it("computes total max 100", () => {
    expect(computeTotal([
      { criterion: "business", points: 50 },
      { criterion: "validation", points: 5 },
      { criterion: "marketing", points: 20 },
      { criterion: "technical", points: 25 },
    ])).toBe(100);
  });
});

describe("score service role restrictions and persistence", () => {
  it("allows business mentor to score business and validation; stores evaluator identity/timestamps", async () => {
    const team = await mkTeam("Alpha");
    const biz = await mkStaff("business", 1);
    const r1 = await upsertScore({ teamId: team.id, criterion: "business", points: 40, comment: "Good", actor: { staffId: biz.id, role: "business" } });
    expect(r1).toEqual({ ok: true });
    const r2 = await upsertScore({ teamId: team.id, criterion: "validation", points: 4, actor: { staffId: biz.id, role: "business" } });
    expect(r2).toEqual({ ok: true });
    const breakdown = await getTeamScoreBreakdown(team.id);
    expect(breakdown.scores.business?.points).toBe(40);
    expect(breakdown.scores.business?.evaluatorId).toBe(biz.id);
    expect(breakdown.scores.validation?.points).toBe(4);
    expect(breakdown.total).toBe(44);
  });

  it("prevents cross-role edits", async () => {
    const team = await mkTeam("Alpha");
    const mkt = await mkStaff("marketing", 1);
    const tech = await mkStaff("technical", 1);
    await expect(upsertScore({ teamId: team.id, criterion: "business", points: 10, actor: { staffId: mkt.id, role: "marketing" } })).resolves.toMatchObject({ ok: false, status: 403 });
    await expect(upsertScore({ teamId: team.id, criterion: "marketing", points: 10, actor: { staffId: tech.id, role: "technical" } })).resolves.toMatchObject({ ok: false, status: 403 });
    await expect(upsertScore({ teamId: team.id, criterion: "technical", points: 10, actor: { staffId: mkt.id, role: "marketing" } })).resolves.toMatchObject({ ok: false, status: 403 });
  });

  it("updates existing score and preserves history in audit log", async () => {
    const team = await mkTeam("Alpha");
    const biz = await mkStaff("business", 1);
    await upsertScore({ teamId: team.id, criterion: "business", points: 30, comment: "first", actor: { staffId: biz.id, role: "business" } });
    await upsertScore({ teamId: team.id, criterion: "business", points: 45, comment: "updated", actor: { staffId: biz.id, role: "business" } });
    const breakdown = await getTeamScoreBreakdown(team.id);
    expect(breakdown.scores.business?.points).toBe(45);
    const audits = await prisma.auditLog.findMany({ where: { action: { in: ["score.create", "score.update"] } }, orderBy: { createdAt: "asc" } });
    expect(audits).toHaveLength(2);
    const meta = audits[1].meta as { previous?: { points?: number }; points?: number };
    expect(meta.previous?.points).toBe(30);
    expect(meta.points).toBe(45);
  });

  it("enforces invalid/out-of-range and missing team", async () => {
    const team = await mkTeam("Alpha");
    const biz = await mkStaff("business", 1);
    await expect(upsertScore({ teamId: team.id, criterion: "business", points: 999, actor: { staffId: biz.id, role: "business" } })).resolves.toMatchObject({ ok: false, status: 400 });
    await expect(upsertScore({ teamId: "00000000-0000-0000-0000-000000000000", criterion: "business", points: 10, actor: { staffId: biz.id, role: "business" } })).resolves.toMatchObject({ ok: false, status: 404 });
  });

  it("isolates scores by team and computes totals per team", async () => {
    const a = await mkTeam("Alpha");
    const b = await mkTeam("Beta");
    const biz = await mkStaff("business", 1);
    const mkt = await mkStaff("marketing", 1);
    const tech = await mkStaff("technical", 1);
    await upsertScore({ teamId: a.id, criterion: "business", points: 50, actor: { staffId: biz.id, role: "business" } });
    await upsertScore({ teamId: a.id, criterion: "validation", points: 5, actor: { staffId: biz.id, role: "business" } });
    await upsertScore({ teamId: a.id, criterion: "marketing", points: 20, actor: { staffId: mkt.id, role: "marketing" } });
    await upsertScore({ teamId: a.id, criterion: "technical", points: 25, actor: { staffId: tech.id, role: "technical" } });
    await upsertScore({ teamId: b.id, criterion: "business", points: 10, actor: { staffId: biz.id, role: "business" } });
    const ba = await getTeamScoreBreakdown(a.id);
    const bb = await getTeamScoreBreakdown(b.id);
    expect(ba.total).toBe(100);
    expect(bb.total).toBe(10);
    expect(bb.scores.validation?.points ?? null).toBeNull();
  });

  it("supports admin override with audit history", async () => {
    const team = await mkTeam("Alpha");
    const biz = await mkStaff("business", 1);
    const admin = await mkStaff("admin", 1);
    await upsertScore({ teamId: team.id, criterion: "marketing", points: 10, actor: { staffId: biz.id, role: "business" } }).catch(() => undefined); // should fail
    const r = await upsertScore({ teamId: team.id, criterion: "marketing", points: 18, actor: { staffId: admin.id, role: "admin" } });
    expect(r).toEqual({ ok: true });
    const r2 = await upsertScore({ teamId: team.id, criterion: "marketing", points: 19, actor: { staffId: admin.id, role: "admin" } });
    expect(r2).toEqual({ ok: true });
    const breakdown = await getTeamScoreBreakdown(team.id);
    expect(breakdown.scores.marketing?.points).toBe(19);
    const audits = await prisma.auditLog.findMany({ where: { action: { in: ["score.override", "score.override_create"] } }, orderBy: { createdAt: "asc" } });
    expect(audits.length).toBe(2);
    const meta2 = audits[1].meta as { previous?: { points?: number } };
    expect(meta2.previous?.points).toBe(18);
  });
});
