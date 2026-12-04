import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { assertSafeDatabaseConnection } from "@/test/test-db";
import { normalizeTeamCode, teamCodeDigest } from "@/lib/auth/team-code";
import { buildImportPreview, parseCsvText } from "./csv";

const HEADER = "Registration ID,First Name,Family Name,Team Name,team_code,Checked In,Checked In At,Check-in Method";

function row(reg: string, first: string, family: string, team: string, code: string, checkedIn = "done", at = "12/3/2026", method = "qr") {
  return [reg, first, family, team, code, checkedIn, at, method].map((v) => `"${v.replace(/"/g, '""')}"`).join(",");
}

function csv(...lines: string[]) {
  return [HEADER, ...lines].join("\n");
}

function sampleCsv() {
  return csv(
    row("KOD-2026-000001", "Amira", "Benali", "Alpha Team", "ABCD-EFGH"),
    row("KOD-2026-000002", "Yacine", "Haddad", "Alpha Team", "ABCD-EFGH"),
    row("KOD-2026-000003", "Lina", "Kaci", "Alpha Team", "ABCD-EFGH"),
    row("KOD-2026-000004", "Samir", "Mansour", "Alpha Team", "ABCD-EFGH"),
    row("KOD-2026-000011", "Nadia", "Brahimi", "Beta Squad", "WXYZ-1234"),
    row("KOD-2026-000012", "Rami", "Saidi", "Beta Squad", "WXYZ-1234"),
    row("KOD-2026-000013", "Sara", "Touati", "Beta Squad", "WXYZ-1234"),
    row("KOD-2026-000014", "Omar", "Ziani", "Beta Squad", "WXYZ-1234"),
  );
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

describe("CSV parsing", () => {
  it("parses valid headers and rows", () => {
    const rows = parseCsvText(sampleCsv());
    expect(rows[0]?.[0]).toBe("Registration ID");
    expect(rows).toHaveLength(9); // header + 8 rows
  });

  it("handles UTF-8 BOM", () => {
    const rows = parseCsvText("\uFEFF" + sampleCsv());
    expect(rows[0]?.[0]).toBe("Registration ID");
    expect(rows[1]?.[0]).toBe("KOD-2026-000001");
  });

  it("handles quoted fields, commas, and escaped quotes", () => {
    const text = csv(
      row("KOD-2026-000001", "Amina, Jr.", 'O"Brien', "Team $One", "ABCD-EFGH"),
    );
    const rows = parseCsvText(text);
    expect(rows[1]?.[1]).toBe("Amina, Jr.");
    expect(rows[1]?.[2]).toBe('O"Brien');
    expect(rows[1]?.[3]).toBe("Team $One");
  });

  it("reports missing columns", () => {
    const bad = "Registration ID,First Name,Family Name,Team Name,team_code\nKOD-2026-000001,A,B,C,ABCD-EFGH";
    const preview = buildImportPreview({ csvText: bad, existingTeams: [], existingParticipants: [] });
    expect(preview.ok).toBe(false);
    expect(preview.errors.some((e) => e.message.includes("Missing required column"))).toBe(true);
  });

  it("reports invalid/malformed rows", () => {
    const bad = `${HEADER}\n"KOD-2026-000001","A","B","C","ABCD-EFGH","done","12/3/2026"`; // missing last col
    const preview = buildImportPreview({ csvText: bad, existingTeams: [], existingParticipants: [] });
    expect(preview.ok).toBe(false);
    expect(preview.errors.some((e) => e.message.includes("Malformed row"))).toBe(true);
  });

  it("rejects empty files", () => {
    const preview = buildImportPreview({ csvText: "", existingTeams: [], existingParticipants: [] });
    expect(preview.ok).toBe(false);
    expect(preview.errors.some((e) => e.message.includes("empty"))).toBe(true);
  });
});

describe("normalization and team code digest", () => {
  it("trims whitespace and removes U+200E/U+200F for the same digest", () => {
    const a = teamCodeDigest(normalizeTeamCode("  ABCD-EFGH  "));
    const b = teamCodeDigest(normalizeTeamCode("\u200EABCD-EFGH\u200F"));
    expect(a).toBe(b);
  });

  it("rejects lowercase variant as different (case-sensitive)", () => {
    expect(teamCodeDigest(normalizeTeamCode("ABCD-EFGH"))).not.toBe(teamCodeDigest(normalizeTeamCode("abcd-efgh")));
  });

  it("rejects missing hyphen as different (hyphen-sensitive)", () => {
    expect(teamCodeDigest(normalizeTeamCode("ABCD-EFGH"))).not.toBe(teamCodeDigest(normalizeTeamCode("ABCDEFGH")));
  });

  it("rejects internal whitespace collapse as different", () => {
    expect(teamCodeDigest(normalizeTeamCode("ABCD EFGH"))).not.toBe(teamCodeDigest(normalizeTeamCode("ABCDEFGH")));
  });

  it("preserves internal characters and capitalization", () => {
    expect(normalizeTeamCode("  Ab-C D  ")).toBe("Ab-C D");
    expect(normalizeTeamCode("ÅBÇ-123")).toBe("ÅBÇ-123");
  });
});

describe("team grouping and conflicts", () => {
  it("groups four participants sharing one code into one team", async () => {
    const preview = buildImportPreview({ csvText: sampleCsv(), existingTeams: [], existingParticipants: [] });
    expect(preview.ok).toBe(true);
    expect(preview.teams).toHaveLength(2);
    expect(preview.teams.find((t) => t.teamName === "Alpha Team")?.memberCount).toBe(4);
    expect(preview.teams.find((t) => t.teamName === "Beta Squad")?.memberCount).toBe(4);
  });

  it("supports multiple unique teams", () => {
    const preview = buildImportPreview({ csvText: sampleCsv(), existingTeams: [], existingParticipants: [] });
    expect(preview.teams.map((t) => t.teamName).sort()).toEqual(["Alpha Team", "Beta Squad"]);
  });

  it("detects same code used by different team names", () => {
    const bad = csv(
      row("KOD-2026-000001", "A", "B", "Team One", "SAME-CODE"),
      row("KOD-2026-000002", "C", "D", "Team Two", "SAME-CODE"),
    );
    const preview = buildImportPreview({ csvText: bad, existingTeams: [], existingParticipants: [] });
    expect(preview.ok).toBe(false);
    expect(preview.errors.some((e) => e.message.includes("different team names"))).toBe(true);
  });

  it("detects same team name used with different codes", () => {
    const bad = csv(
      row("KOD-2026-000001", "A", "B", "Team One", "CODE-AAAA"),
      row("KOD-2026-000002", "C", "D", "Team One", "CODE-BBBB"),
    );
    const preview = buildImportPreview({ csvText: bad, existingTeams: [], existingParticipants: [] });
    expect(preview.ok).toBe(false);
    expect(preview.errors.some((e) => e.message.includes("different team codes"))).toBe(true);
  });

  it("detects duplicate registration IDs", () => {
    const bad = csv(
      row("KOD-2026-000001", "A", "B", "Team One", "CODE-AAAA"),
      row("KOD-2026-000001", "C", "D", "Team Two", "CODE-BBBB"),
    );
    const preview = buildImportPreview({ csvText: bad, existingTeams: [], existingParticipants: [] });
    expect(preview.ok).toBe(false);
    expect(preview.errors.some((e) => e.message.includes("Duplicate Registration ID"))).toBe(true);
  });
});
