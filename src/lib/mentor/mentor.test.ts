import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { assertSafeDatabaseConnection } from "@/test/test-db";
import { getAuthorizedFileForDownload } from "@/lib/upload/submission-service";
import { listMentorTeams, getMentorTeamDetail } from "./data";

beforeEach(async () => {
  await assertSafeDatabaseConnection(async (sql) => prisma.$queryRawUnsafe(sql));
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_log", "import_runs", "github_deliveries", "github_checks", "scores", "ranking_publication", "submission_period", "deliverable_files", "submissions", "sessions", "participants", "teams", "staff_users" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => { await prisma.$disconnect(); });

async function seed() {
  const team = await prisma.team.create({
    data: { name: "Team Alpha", nameKey: "team alpha", codeDigest: createHash("sha256").update("seed-alpha").digest("hex") },
  });
  const otherTeam = await prisma.team.create({
    data: { name: "Team Beta", nameKey: "team beta", codeDigest: createHash("sha256").update("seed-beta").digest("hex") },
  });
  await prisma.participant.create({
    data: { teamId: team.id, registrationId: "R1", firstName: "Alice", familyName: "Smith", checkinStatusRaw: "checked_in" },
  });
  await prisma.submission.create({
    data: { teamId: team.id, githubUrl: "https://github.com/Org/Repo", designUrl: "https://figma.com/file/abc" },
  });
  const marketing = await prisma.deliverableFile.create({
    data: { teamId: team.id, kind: "marketing", originalFilename: "m.pdf", storageKey: "k/m.pdf", sizeBytes: BigInt(10), sha256: createHash("sha256").update("m").digest("hex"), mime: "application/pdf", status: "active" },
  });
  const business = await prisma.deliverableFile.create({
    data: { teamId: team.id, kind: "business", originalFilename: "b.pdf", storageKey: "k/b.pdf", sizeBytes: BigInt(10), sha256: createHash("sha256").update("b").digest("hex"), mime: "application/pdf", status: "active" },
  });
  const evidence = await prisma.deliverableFile.create({
    data: { teamId: team.id, kind: "evidence", originalFilename: "e.pdf", storageKey: "k/e.pdf", sizeBytes: BigInt(10), sha256: createHash("sha256").update("e").digest("hex"), mime: "application/pdf", status: "active" },
  });
  await prisma.githubCheck.create({
    data: { teamId: team.id, status: "inconclusive", initialSha: "initsha", finalSha: "finalsha", details: { reason: "GitHub App not installed.", evidenceSummary: "Inconclusive.", defaultBranch: "main", installationId: null, postDeadlineActivity: [] } as unknown as object },
  });
  return { team, otherTeam, marketing, business, evidence };
}

describe("mentor data projections (role isolation)", () => {
  it("business sees only business/evidence file metadata and no github/marketing/design", async () => {
    const { team } = await seed();
    const list = await listMentorTeams("business");
    expect(list).toHaveLength(2);
    const item = list.find((t) => t.id === team.id)!;
    expect(item.businessFile?.originalFilename).toBe("b.pdf");
    expect(item.evidenceFile?.originalFilename).toBe("e.pdf");
    expect((item as Record<string, unknown>).marketingFile).toBeUndefined();
    expect((item as Record<string, unknown>).designUrl).toBeUndefined();
    expect((item as Record<string, unknown>).githubUrl).toBeUndefined();
    expect((item as Record<string, unknown>).githubStatus).toBeUndefined();
    // no participant personal info
    expect(JSON.stringify(item)).not.toContain("Alice");
    expect(JSON.stringify(item)).not.toContain("Smith");
    expect(JSON.stringify(item)).not.toContain("checkin");
  });

  it("marketing sees only design url + marketing file and no business/evidence/github", async () => {
    const { team } = await seed();
    const item = (await listMentorTeams("marketing")).find((t) => t.id === team.id)!;
    expect(item.designUrl).toBe("https://figma.com/file/abc");
    expect(item.marketingFile?.originalFilename).toBe("m.pdf");
    expect((item as Record<string, unknown>).businessFile).toBeUndefined();
    expect((item as Record<string, unknown>).evidenceFile).toBeUndefined();
    expect((item as Record<string, unknown>).githubUrl).toBeUndefined();
  });

  it("technical sees github fields/status only and no PDFs/design", async () => {
    const { team } = await seed();
    const detail = await getMentorTeamDetail("technical", team.id);
    expect(detail?.githubUrl).toBe("https://github.com/Org/Repo");
    expect(detail?.githubStatus).toBe("inconclusive");
    expect(detail?.github?.latest?.reason).toContain("not installed");
    expect(detail?.github?.repo?.owner).toBe("Org");
    expect((detail as Record<string, unknown>).marketingFile).toBeUndefined();
    expect((detail as Record<string, unknown>).businessFile).toBeUndefined();
    expect((detail as Record<string, unknown>).evidenceFile).toBeUndefined();
    expect((detail as Record<string, unknown>).designUrl).toBeUndefined();
    expect(JSON.stringify(detail)).not.toContain("Alice");
  });

  it("search filters by team name", async () => {
    await seed();
    expect((await listMentorTeams("business", "Alpha")).map((t) => t.name)).toEqual(["Team Alpha"]);
    expect((await listMentorTeams("business", "zzz"))).toEqual([]);
  });
});

describe("file download authorization (mentor matrix)", () => {
  it("allows business mentor to download business and evidence but not marketing", async () => {
    const { marketing, business, evidence } = await seed();
    const base = { subjectType: "staff" as const, teamId: null, role: "business" as const };
    await expect(getAuthorizedFileForDownload({ fileId: business.id, session: base })).resolves.toMatchObject({ ok: true });
    await expect(getAuthorizedFileForDownload({ fileId: evidence.id, session: base })).resolves.toMatchObject({ ok: true });
    const denied = await getAuthorizedFileForDownload({ fileId: marketing.id, session: base });
    expect(denied.ok).toBe(false);
  });

  it("allows marketing mentor to download marketing but not business/evidence", async () => {
    const { marketing, business, evidence } = await seed();
    const base = { subjectType: "staff" as const, teamId: null, role: "marketing" as const };
    await expect(getAuthorizedFileForDownload({ fileId: marketing.id, session: base })).resolves.toMatchObject({ ok: true });
    expect((await getAuthorizedFileForDownload({ fileId: business.id, session: base })).ok).toBe(false);
    expect((await getAuthorizedFileForDownload({ fileId: evidence.id, session: base })).ok).toBe(false);
  });

  it("denies technical mentor from all PDF downloads", async () => {
    const { marketing, business, evidence } = await seed();
    const base = { subjectType: "staff" as const, teamId: null, role: "technical" as const };
    expect((await getAuthorizedFileForDownload({ fileId: marketing.id, session: base })).ok).toBe(false);
    expect((await getAuthorizedFileForDownload({ fileId: business.id, session: base })).ok).toBe(false);
    expect((await getAuthorizedFileForDownload({ fileId: evidence.id, session: base })).ok).toBe(false);
  });

  it("denies team session from other team's file and allows own", async () => {
    const { team, otherTeam, business } = await seed();
    const own = await getAuthorizedFileForDownload({ fileId: business.id, session: { subjectType: "team", teamId: team.id, role: null } });
    expect(own.ok).toBe(true);
    const other = await getAuthorizedFileForDownload({ fileId: business.id, session: { subjectType: "team", teamId: otherTeam.id, role: null } });
    expect(other.ok).toBe(false);
  });

  it("allows admin to download any deliverable", async () => {
    const { marketing, business, evidence } = await seed();
    const base = { subjectType: "staff" as const, teamId: null, role: "admin" as const };
    expect((await getAuthorizedFileForDownload({ fileId: marketing.id, session: base })).ok).toBe(true);
    expect((await getAuthorizedFileForDownload({ fileId: business.id, session: base })).ok).toBe(true);
    expect((await getAuthorizedFileForDownload({ fileId: evidence.id, session: base })).ok).toBe(true);
  });
});
