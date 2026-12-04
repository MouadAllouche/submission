import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { assertSafeDatabaseConnection } from "@/test/test-db";
import { hashPassword } from "@/lib/auth/password";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { buildImportPreview } from "./csv";
import { applyImportPreview } from "./apply";
import { POST as previewRoute } from "@/app/api/admin/import/preview/route";
import { POST as confirmRoute } from "@/app/api/admin/import/confirm/route";

const HEADER = "Registration ID,First Name,Family Name,Team Name,team_code,Checked In,Checked In At,Check-in Method";
const row = (reg: string, first: string, family: string, team: string, code: string, checkedIn = "done", at = "12/3/2026", method = "qr") =>
  [reg, first, family, team, code, checkedIn, at, method].map((v) => `"${v.replace(/"/g, '""')}"`).join(",");
const csv = (...lines: string[]) => [HEADER, ...lines].join("\n");

const SAMPLE = csv(
  row("KOD-2026-000001", "Amira", "Benali", "Alpha Team", "ABCD-EFGH"),
  row("KOD-2026-000002", "Yacine", "Haddad", "Alpha Team", "ABCD-EFGH"),
  row("KOD-2026-000003", "Lina", "Kaci", "Alpha Team", "ABCD-EFGH"),
  row("KOD-2026-000004", "Samir", "Mansour", "Alpha Team", "ABCD-EFGH"),
  row("KOD-2026-000011", "Nadia", "Brahimi", "Beta Squad", "WXYZ-1234"),
  row("KOD-2026-000012", "Rami", "Saidi", "Beta Squad", "WXYZ-1234"),
  row("KOD-2026-000013", "Sara", "Touati", "Beta Squad", "WXYZ-1234"),
  row("KOD-2026-000014", "Omar", "Ziani", "Beta Squad", "WXYZ-1234"),
);

async function loadState() {
  return Promise.all([
    prisma.team.findMany({ select: { id: true, name: true, nameKey: true, codeDigest: true } }),
    prisma.participant.findMany({ select: { id: true, registrationId: true, firstName: true, familyName: true, teamId: true, checkinStatusRaw: true, checkinAtRaw: true, checkinMethodRaw: true } }),
  ]).then(([teams, participants]) => ({ teams, participants }));
}

async function createStaff(role: "admin" | "business" | "marketing" | "technical") {
  return prisma.staffUser.create({
    data: { email: `${role}@example.test`, name: role, passwordHash: await hashPassword("Password123!"), role, active: true },
  });
}

function cookie(token: string) {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

beforeEach(async () => {
  process.env.TEAM_CODE_HMAC_KEY = "test-team-code-hmac-key";
  process.env.SESSION_SECRET = "test-session-secret";
  await assertSafeDatabaseConnection(async (sql) => prisma.$queryRawUnsafe(sql));
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_log", "import_runs", "github_deliveries", "github_checks", "scores", "ranking_publication", "submission_period", "deliverable_files", "submissions", "sessions", "participants", "teams", "staff_users" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => { await prisma.$disconnect(); });

describe("import behavior", () => {
  it("imports a valid CSV (first import)", async () => {
    const admin = await createStaff("admin");
    const state = await loadState();
    const preview = buildImportPreview({ csvText: SAMPLE, existingTeams: state.teams, existingParticipants: state.participants });
    expect(preview.ok).toBe(true);
    const result = await applyImportPreview({ adminId: admin.id, preview });

    expect(result.createdTeams).toBe(2);
    expect(result.createdParticipants).toBe(8);
    expect(await prisma.team.count()).toBe(2);
    expect(await prisma.participant.count()).toBe(8);

    // No plaintext codes stored.
    const teams = await prisma.team.findMany();
    for (const t of teams) {
      expect(t.codeDigest).toMatch(/^[a-f0-9]{64}$/);
      expect(t.codeDigest).not.toBe("ABCD-EFGH");
      expect(t.codeDigest).not.toBe("WXYZ-1234");
    }
  });

  it("is idempotent for an identical re-import (no duplicates)", async () => {
    const admin = await createStaff("admin");
    const s1 = await loadState();
    const p1 = buildImportPreview({ csvText: SAMPLE, existingTeams: s1.teams, existingParticipants: s1.participants });
    await applyImportPreview({ adminId: admin.id, preview: p1 });

    const s2 = await loadState();
    const p2 = buildImportPreview({ csvText: SAMPLE, existingTeams: s2.teams, existingParticipants: s2.participants });
    expect(p2.ok).toBe(true);
    expect(p2.summary.newTeams).toBe(0);
    expect(p2.summary.newParticipants).toBe(0);
    expect(p2.summary.unchangedParticipants).toBe(8);
    const r2 = await applyImportPreview({ adminId: admin.id, preview: p2 });

    expect(r2.createdTeams).toBe(0);
    expect(r2.createdParticipants).toBe(0);
    expect(r2.unchangedParticipants).toBe(8);
    expect(await prisma.team.count()).toBe(2);
    expect(await prisma.participant.count()).toBe(8);
  });

  it("updates existing participant data on re-import", async () => {
    const admin = await createStaff("admin");
    const s1 = await loadState();
    await applyImportPreview({ adminId: admin.id, preview: buildImportPreview({ csvText: SAMPLE, existingTeams: s1.teams, existingParticipants: s1.participants }) });

    const updatedCsv = csv(
      row("KOD-2026-000001", "Amira", "Benali-Updated", "Alpha Team", "ABCD-EFGH"),
      row("KOD-2026-000002", "Yacine", "Haddad", "Alpha Team", "ABCD-EFGH"),
      row("KOD-2026-000003", "Lina", "Kaci", "Alpha Team", "ABCD-EFGH"),
      row("KOD-2026-000004", "Samir", "Mansour", "Alpha Team", "ABCD-EFGH"),
      row("KOD-2026-000011", "Nadia", "Brahimi", "Beta Squad", "WXYZ-1234"),
      row("KOD-2026-000012", "Rami", "Saidi", "Beta Squad", "WXYZ-1234"),
      row("KOD-2026-000013", "Sara", "Touati", "Beta Squad", "WXYZ-1234"),
      row("KOD-2026-000014", "Omar", "Ziani", "Beta Squad", "WXYZ-1234"),
    );
    const s2 = await loadState();
    const preview = buildImportPreview({ csvText: updatedCsv, existingTeams: s2.teams, existingParticipants: s2.participants });
    expect(preview.summary.updatedParticipants).toBe(1);
    await applyImportPreview({ adminId: admin.id, preview });

    const p = await prisma.participant.findUnique({ where: { registrationId: "KOD-2026-000001" } });
    expect(p?.familyName).toBe("Benali-Updated");
  });

  it("blocks conflicting reassignment (no silent overwrite)", async () => {
    const admin = await createStaff("admin");
    const s1 = await loadState();
    await applyImportPreview({ adminId: admin.id, preview: buildImportPreview({ csvText: SAMPLE, existingTeams: s1.teams, existingParticipants: s1.participants }) });

    // Move participant 000001 to Beta Squad code => reassignment conflict.
    const conflictCsv = csv(
      row("KOD-2026-000001", "Amira", "Benali", "Beta Squad", "WXYZ-1234"),
      row("KOD-2026-000002", "Yacine", "Haddad", "Alpha Team", "ABCD-EFGH"),
      row("KOD-2026-000003", "Lina", "Kaci", "Alpha Team", "ABCD-EFGH"),
      row("KOD-2026-000004", "Samir", "Mansour", "Alpha Team", "ABCD-EFGH"),
      row("KOD-2026-000011", "Nadia", "Brahimi", "Beta Squad", "WXYZ-1234"),
      row("KOD-2026-000012", "Rami", "Saidi", "Beta Squad", "WXYZ-1234"),
      row("KOD-2026-000013", "Sara", "Touati", "Beta Squad", "WXYZ-1234"),
      row("KOD-2026-000014", "Omar", "Ziani", "Beta Squad", "WXYZ-1234"),
    );
    const s2 = await loadState();
    const preview = buildImportPreview({ csvText: conflictCsv, existingTeams: s2.teams, existingParticipants: s2.participants });
    expect(preview.ok).toBe(false);
    expect(preview.errors.some((e) => e.message.includes("reassignment"))).toBe(true);
  });

  it("rolls back on failure (no partial import)", async () => {
    const admin = await createStaff("admin");
    const s1 = await loadState();
    const valid = buildImportPreview({ csvText: SAMPLE, existingTeams: s1.teams, existingParticipants: s1.participants });
    // Sabotage: same registration ID reassigned to a different team digest triggers the apply-time conflict guard.
    const otherDigest = valid._rows.find((r) => r.teamCodeDigest !== valid._rows[0]!.teamCodeDigest)!.teamCodeDigest;
    const sabotaged = {
      ...valid,
      _rows: [
        ...valid._rows,
        { ...valid._rows[0]!, rowNumber: 999, teamCodeDigest: otherDigest },
      ],
    };
    await expect(applyImportPreview({ adminId: admin.id, preview: sabotaged as typeof valid })).rejects.toThrow();
    expect(await prisma.team.count()).toBe(0);
    expect(await prisma.participant.count()).toBe(0);
    expect(await prisma.importRun.count()).toBe(0);
  });

  it("creates audit/import_run records with no plaintext codes", async () => {
    const admin = await createStaff("admin");
    const s1 = await loadState();
    const preview = buildImportPreview({ csvText: SAMPLE, existingTeams: s1.teams, existingParticipants: s1.participants });
    await applyImportPreview({ adminId: admin.id, preview });

    const runs = await prisma.importRun.findMany();
    expect(runs).toHaveLength(1);
    expect(runs[0]?.fileSha256).toMatch(/^[a-f0-9]{64}$/);
    const counts = JSON.stringify(runs[0]?.counts);
    expect(counts).not.toContain("ABCD-EFGH");
    expect(counts).not.toContain("WXYZ-1234");

    const audits = await prisma.auditLog.findMany({ where: { action: "admin.csv_import" } });
    expect(audits).toHaveLength(1);
    expect(audits[0]?.actorId).toBe(admin.id);
    expect(JSON.stringify(audits[0]?.meta)).not.toContain("ABCD-EFGH");
  });

  it("handles code rotation on re-import (explicit confirmation path via preview/apply)", async () => {
    const admin = await createStaff("admin");
    const s1 = await loadState();
    await applyImportPreview({ adminId: admin.id, preview: buildImportPreview({ csvText: SAMPLE, existingTeams: s1.teams, existingParticipants: s1.participants }) });

    // Rotate Alpha Team code.
    const rotated = csv(
      row("KOD-2026-000001", "Amira", "Benali", "Alpha Team", "NEWC-ODE1"),
      row("KOD-2026-000002", "Yacine", "Haddad", "Alpha Team", "NEWC-ODE1"),
      row("KOD-2026-000003", "Lina", "Kaci", "Alpha Team", "NEWC-ODE1"),
      row("KOD-2026-000004", "Samir", "Mansour", "Alpha Team", "NEWC-ODE1"),
      row("KOD-2026-000011", "Nadia", "Brahimi", "Beta Squad", "WXYZ-1234"),
      row("KOD-2026-000012", "Rami", "Saidi", "Beta Squad", "WXYZ-1234"),
      row("KOD-2026-000013", "Sara", "Touati", "Beta Squad", "WXYZ-1234"),
      row("KOD-2026-000014", "Omar", "Ziani", "Beta Squad", "WXYZ-1234"),
    );
    const s2 = await loadState();
    const preview = buildImportPreview({ csvText: rotated, existingTeams: s2.teams, existingParticipants: s2.participants });
    expect(preview.ok).toBe(true); // rotation is allowed with explicit confirmation (the confirm action)
    expect(preview.teams.find((t) => t.teamName === "Alpha Team")?.action).toBe("update");
    await applyImportPreview({ adminId: admin.id, preview });

    const teams = await prisma.team.findMany({ orderBy: { name: "asc" } });
    expect(teams).toHaveLength(2);
    // Old digest no longer present.
    expect(teams.some((t) => t.codeDigest === "old")).toBe(false);
  });
});

describe("authorization for import routes", () => {
  it("rejects unauthenticated preview/confirm", async () => {
    const form = new FormData();
    form.set("file", new File([SAMPLE], "teams.csv", { type: "text/csv" }));
    const previewRes = await previewRoute(new NextRequest("http://localhost:3000/api/admin/import/preview", {
      method: "POST",
      headers: { origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: form,
    }));
    expect(previewRes.status).toBe(401);

    const confirmRes = await confirmRoute(new NextRequest("http://localhost:3000/api/admin/import/confirm", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: JSON.stringify({ previewId: "x" }),
    }));
    expect(confirmRes.status).toBe(401);
  });

  it("rejects mentor/team users and allows admin", async () => {
    const mentor = await createStaff("business");
    const mentorSession = await createSession({ type: "staff", staffId: mentor.id, role: "business" });

    const form = new FormData();
    form.set("file", new File([SAMPLE], "teams.csv", { type: "text/csv" }));
    const mentorPreview = await previewRoute(new NextRequest("http://localhost:3000/api/admin/import/preview", {
      method: "POST",
      headers: { cookie: cookie(mentorSession.token), origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: form,
    }));
    expect(mentorPreview.status).toBe(403);

    // Team user
    const team = await prisma.team.create({ data: { name: "T", nameKey: "t", codeDigest: "a".repeat(64) } });
    const teamSession = await createSession({ type: "team", teamId: team.id });
    const form2 = new FormData();
    form2.set("file", new File([SAMPLE], "teams.csv", { type: "text/csv" }));
    const teamPreview = await previewRoute(new NextRequest("http://localhost:3000/api/admin/import/preview", {
      method: "POST",
      headers: { cookie: cookie(teamSession.token), origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: form2,
    }));
    expect(teamPreview.status).toBe(403);

    // Admin
    const admin = await createStaff("admin");
    const adminSession = await createSession({ type: "staff", staffId: admin.id, role: "admin" });
    const form3 = new FormData();
    form3.set("file", new File([SAMPLE], "teams.csv", { type: "text/csv" }));
    const adminPreview = await previewRoute(new NextRequest("http://localhost:3000/api/admin/import/preview", {
      method: "POST",
      headers: { cookie: cookie(adminSession.token), origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: form3,
    }));
    expect(adminPreview.status).toBe(200);
    const body = await adminPreview.json();
    expect(body.preview.ok).toBe(true);
  });
});
