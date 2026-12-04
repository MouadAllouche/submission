import { createHash } from "node:crypto";
import { normalizeTeamCode, teamCodeDigest } from "@/lib/auth/team-code";

export const REQUIRED_COLUMNS = [
  "Registration ID",
  "First Name",
  "Family Name",
  "Team Name",
  "team_code",
  "Checked In",
  "Checked In At",
  "Check-in Method",
] as const;

export type RequiredColumn = (typeof REQUIRED_COLUMNS)[number];

export type RawRow = Record<string, string>;

export type ParsedRow = {
  rowNumber: number; // 1-based data row number (excluding header)
  registrationId: string;
  firstName: string;
  familyName: string;
  teamName: string;
  teamNameKey: string;
  teamCodeNormalized: string;
  teamCodeDigest: string;
  checkedIn: string;
  checkedInAtRaw: string;
  checkinMethodRaw: string;
};

export type RowIssue = {
  rowNumber: number;
  level: "error" | "warning";
  message: string;
  registrationId?: string;
};

export type TeamPreview = {
  teamName: string;
  teamNameKey: string;
  codeDigest: string;
  memberCount: number;
  registrationIds: string[];
  action: "create" | "unchanged" | "update" | "conflict";
  conflicts: string[];
  warnings: string[];
  existingTeamId?: string;
};

export type ParticipantPreview = {
  registrationId: string;
  teamName: string;
  action: "create" | "unchanged" | "update" | "conflict";
  conflicts: string[];
};

export type ImportPreview = {
  ok: boolean;
  fileSha256: string;
  totalRows: number;
  columns: string[];
  errors: RowIssue[];
  warnings: RowIssue[];
  teams: TeamPreview[];
  participants: ParticipantPreview[];
  summary: {
    newTeams: number;
    existingTeams: number;
    unchangedTeams: number;
    conflictTeams: number;
    newParticipants: number;
    unchangedParticipants: number;
    updatedParticipants: number;
    conflictParticipants: number;
    invalidRows: number;
  };
  /** Internal: normalized rows for confirmed import. Never include in API responses. */
  _rows: ParsedRow[];
};

const BIDI_MARKS = /[\u200E\u200F]/g;
// Control chars except tab/newline/cr (already handled by CSV structure) and normal spaces.
const OTHER_INVISIBLE_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\u202A-\u202E\u2066-\u2069\uFEFF]/g;

function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, "");
}

function normalizeTextField(value: string): { value: string; hadBidi: boolean; hadOtherInvisible: boolean } {
  const withoutBidi = value.replace(BIDI_MARKS, "");
  const hadBidi = withoutBidi !== value;
  const hadOtherInvisible = OTHER_INVISIBLE_RE.test(withoutBidi);
  // Reset regex state (global).
  OTHER_INVISIBLE_RE.lastIndex = 0;
  const cleaned = withoutBidi.replace(OTHER_INVISIBLE_RE, "");
  return { value: cleaned.trim(), hadBidi, hadOtherInvisible };
}

export function normalizeTeamNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Minimal RFC 4180-style CSV parser. Supports quoted fields, commas inside
 * quotes, escaped quotes (""), CRLF/LF, and a final line without newline.
 * Does not execute formulas; returns raw strings only.
 */
export function parseCsvText(input: string): string[][] {
  const text = stripBom(input);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  // Flush last field/row if file didn't end with newline.
  if (inQuotes) {
    // Unclosed quote: treat as parse error by returning a sentinel; caller validates.
    row.push(field);
    rows.push(row);
    (rows as unknown as { __unclosedQuote?: boolean }).__unclosedQuote = true;
    return rows;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // Drop a single trailing empty row caused by final newline.
  if (rows.length > 0) {
    const last = rows[rows.length - 1];
    if (last && last.length === 1 && last[0] === "") {
      rows.pop();
    }
  }
  return rows;
}

export function hasUnclosedQuote(rows: string[][]): boolean {
  return (rows as unknown as { __unclosedQuote?: boolean }).__unclosedQuote === true;
}

function isEmptyRow(row: string[]): boolean {
  return row.every((cell) => cell.trim() === "");
}

export type ExistingTeam = {
  id: string;
  name: string;
  nameKey: string;
  codeDigest: string;
};

export type ExistingParticipant = {
  id: string;
  registrationId: string;
  firstName: string;
  familyName: string;
  teamId: string;
  checkinStatusRaw: string | null;
  checkinAtRaw: string | null;
  checkinMethodRaw: string | null;
};

export function buildImportPreview(params: {
  csvText: string;
  existingTeams: ExistingTeam[];
  existingParticipants: ExistingParticipant[];
}): ImportPreview {
  const fileSha256 = sha256Hex(params.csvText);
  const errors: RowIssue[] = [];
  const warnings: RowIssue[] = [];

  const rows = parseCsvText(params.csvText);
  if (hasUnclosedQuote(rows)) {
    errors.push({ rowNumber: 0, level: "error", message: "CSV has an unclosed quote." });
  }

  const nonEmpty = rows.filter((r) => !isEmptyRow(r));
  if (nonEmpty.length === 0) {
    errors.push({ rowNumber: 0, level: "error", message: "CSV file is empty." });
    return emptyPreview(fileSha256, [], errors, warnings);
  }

  const header = (nonEmpty[0] ?? []).map((h) => normalizeTextField(h).value);
  const required = [...REQUIRED_COLUMNS];
  const missing = required.filter((col) => !header.includes(col));
  const unexpected = header.filter((col) => !required.includes(col as RequiredColumn));

  for (const col of missing) {
    errors.push({ rowNumber: 0, level: "error", message: `Missing required column: ${col}` });
  }
  for (const col of unexpected) {
    if (col) {
      warnings.push({ rowNumber: 0, level: "warning", message: `Unknown extra column will be ignored: ${col}` });
    }
  }

  if (missing.length > 0) {
    return emptyPreview(fileSha256, header, errors, warnings);
  }

  const index = (name: RequiredColumn): number => header.indexOf(name);
  const idx = {
    registrationId: index("Registration ID"),
    firstName: index("First Name"),
    familyName: index("Family Name"),
    teamName: index("Team Name"),
    teamCode: index("team_code"),
    checkedIn: index("Checked In"),
    checkedInAt: index("Checked In At"),
    checkinMethod: index("Check-in Method"),
  };

  const parsedRows: ParsedRow[] = [];
  const seenRegistrationIds = new Map<string, number>();

  for (let i = 1; i < nonEmpty.length; i++) {
    const raw = nonEmpty[i] ?? [];
    const rowNumber = i; // data row number excluding header
    if (raw.length !== header.length) {
      errors.push({
        rowNumber,
        level: "error",
        message: `Malformed row: expected ${header.length} columns, got ${raw.length}.`,
      });
      continue;
    }

    const get = (colIdx: number): { value: string; hadBidi: boolean; hadOtherInvisible: boolean } =>
      normalizeTextField(raw[colIdx] ?? "");

    const registration = get(idx.registrationId);
    const firstName = get(idx.firstName);
    const familyName = get(idx.familyName);
    const teamName = get(idx.teamName);
    const teamCodeRaw = raw[idx.teamCode] ?? "";
    // Team code uses D-38 only (trim + remove U+200E/U+200F). No other normalization.
    const teamCodeNormalized = normalizeTeamCode(teamCodeRaw);
    const teamCodeHadOtherInvisible = OTHER_INVISIBLE_RE.test(teamCodeRaw.replace(BIDI_MARKS, ""));
    OTHER_INVISIBLE_RE.lastIndex = 0;
    const checkedIn = get(idx.checkedIn);
    const checkedInAt = get(idx.checkedInAt);
    const checkinMethod = get(idx.checkinMethod);

    const regId = registration.value;
    if (!regId) errors.push({ rowNumber, level: "error", message: "Registration ID is empty." });
    if (!firstName.value) errors.push({ rowNumber, level: "error", message: "First Name is empty." });
    if (!familyName.value) errors.push({ rowNumber, level: "error", message: "Family Name is empty." });
    if (!teamName.value) errors.push({ rowNumber, level: "error", message: "Team Name is empty." });
    if (!teamCodeNormalized) errors.push({ rowNumber, level: "error", message: "team_code is empty." });

    if (regId) {
      const prev = seenRegistrationIds.get(regId);
      if (prev !== undefined) {
        errors.push({
          rowNumber,
          level: "error",
          message: `Duplicate Registration ID "${regId}" (also row ${prev}).`,
          registrationId: regId,
        });
      } else {
        seenRegistrationIds.set(regId, rowNumber);
      }
    }

    // Warnings for other invisible chars (not removed).
    const invisibleFields: Array<[string, { hadOtherInvisible: boolean }]> = [
      ["Registration ID", registration],
      ["First Name", firstName],
      ["Family Name", familyName],
      ["Team Name", teamName],
      ["Checked In", checkedIn],
      ["Checked In At", checkedInAt],
      ["Check-in Method", checkinMethod],
    ];
    for (const [label, fieldVal] of invisibleFields) {
      if (fieldVal.hadOtherInvisible) {
        warnings.push({ rowNumber, level: "warning", message: `${label} contains unsupported invisible characters (reported, not removed).`, registrationId: regId || undefined });
      }
    }
    if (teamCodeHadOtherInvisible) {
      warnings.push({ rowNumber, level: "warning", message: "team_code contains unsupported invisible characters (reported, not removed).", registrationId: regId || undefined });
    }

    // Pattern warnings (observed format, non-blocking).
    if (regId && !/^KOD-\d{4}-[0-9A-Fa-f]{6}$/.test(regId)) {
      warnings.push({ rowNumber, level: "warning", message: `Registration ID "${regId}" does not match the observed pattern.`, registrationId: regId });
    }
    if (teamCodeNormalized && !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(teamCodeNormalized)) {
      warnings.push({ rowNumber, level: "warning", message: "team_code does not match the observed pattern.", registrationId: regId || undefined });
    }
    if (checkedInAt.value && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(checkedInAt.value)) {
      warnings.push({ rowNumber, level: "warning", message: "Checked In At is unparseable/ambiguous (kept as raw text).", registrationId: regId || undefined });
    }

    // Ignore completely invalid rows for grouping.
    if (!regId || !firstName.value || !familyName.value || !teamName.value || !teamCodeNormalized) {
      continue;
    }
    // Also skip rows with duplicate reg id for grouping (they're errors).
    const firstSeen = seenRegistrationIds.get(regId);
    if (firstSeen !== rowNumber) continue;

    parsedRows.push({
      rowNumber,
      registrationId: regId,
      firstName: firstName.value,
      familyName: familyName.value,
      teamName: teamName.value,
      teamNameKey: normalizeTeamNameKey(teamName.value),
      teamCodeNormalized,
      teamCodeDigest: teamCodeDigest(teamCodeNormalized),
      checkedIn: checkedIn.value,
      checkedInAtRaw: checkedInAt.value,
      checkinMethodRaw: checkinMethod.value,
    });
  }

  // Team/code consistency checks.
  const byDigest = new Map<string, { names: Set<string>; keys: Set<string>; rows: ParsedRow[] }>();
  const byNameKey = new Map<string, { names: Set<string>; digests: Set<string>; rows: ParsedRow[] }>();
  for (const row of parsedRows) {
    const d = byDigest.get(row.teamCodeDigest) ?? { names: new Set<string>(), keys: new Set<string>(), rows: [] };
    d.names.add(row.teamName);
    d.keys.add(row.teamNameKey);
    d.rows.push(row);
    byDigest.set(row.teamCodeDigest, d);

    const n = byNameKey.get(row.teamNameKey) ?? { names: new Set<string>(), digests: new Set<string>(), rows: [] };
    n.names.add(row.teamName);
    n.digests.add(row.teamCodeDigest);
    n.rows.push(row);
    byNameKey.set(row.teamNameKey, n);
  }

  for (const [digest, group] of byDigest) {
    if (group.keys.size > 1) {
      const names = [...group.names].join(", ");
      for (const row of group.rows) {
        errors.push({
          rowNumber: row.rowNumber,
          level: "error",
          message: `Same team_code is used by different team names: ${names}.`,
          registrationId: row.registrationId,
        });
      }
    }
    // Mark digest as conflicting for preview.
    void digest;
  }

  for (const [, group] of byNameKey) {
    if (group.digests.size > 1) {
      const names = [...group.names].join(", ");
      for (const row of group.rows) {
        errors.push({
          rowNumber: row.rowNumber,
          level: "error",
          message: `Team name "${names}" is associated with different team codes.`,
          registrationId: row.registrationId,
        });
      }
    }
  }

  // Build team previews.
  const existingTeamByDigest = new Map(params.existingTeams.map((t) => [t.codeDigest, t]));
  const existingTeamByNameKey = new Map(params.existingTeams.map((t) => [t.nameKey, t]));
  const teams: TeamPreview[] = [];
  for (const [digest, group] of byDigest) {
    const name = [...group.names][0] ?? "";
    const nameKey = [...group.keys][0] ?? normalizeTeamNameKey(name);
    const existingByDigest = existingTeamByDigest.get(digest);
    const existingByName = existingTeamByNameKey.get(nameKey);
    const conflicts: string[] = [];
    const teamWarnings: string[] = [];

    if (group.keys.size > 1) conflicts.push("Same code maps to multiple team names.");
    const nameGroup = byNameKey.get(nameKey);
    if (nameGroup && nameGroup.digests.size > 1) conflicts.push("Same team name maps to multiple codes.");

    // A digest exists but is attached to a different existing team name key -> rename (update, explicit confirm via import).
    if (existingByDigest && existingByDigest.nameKey !== nameKey) {
      conflicts.push(`Existing team with this code has a different name ("${existingByDigest.name}"). Re-import will rename it after confirmation.`);
    }
    // Name exists but with a different digest -> code rotation (update, explicit confirm via import).
    if (existingByName && existingByName.codeDigest !== digest) {
      conflicts.push(`Existing team "${existingByName.name}" has a different code. Code rotation requires explicit confirmation.`);
    }
    // Both name and digest exist but point to different DB teams -> blocking conflict.
    if (existingByDigest && existingByName && existingByDigest.id !== existingByName.id) {
      conflicts.push("Team name and team code match different existing teams; cannot resolve automatically.");
    }

    if (group.rows.length !== 4) {
      teamWarnings.push(`Team has ${group.rows.length} participants (expected 4).`);
    }

    // Duplicate person name in same team.
    const seenNames = new Set<string>();
    for (const r of group.rows) {
      const k = `${r.firstName.toLowerCase()}|${r.familyName.toLowerCase()}`;
      if (seenNames.has(k)) teamWarnings.push(`Possible duplicate participant name in team: ${r.firstName} ${r.familyName}.`);
      seenNames.add(k);
    }

    let action: TeamPreview["action"];
    if (conflicts.some((c) => c.includes("multiple team names") || c.includes("multiple codes") || c.includes("different existing teams"))) {
      action = "conflict";
    } else if (!existingByDigest && !existingByName) {
      action = "create";
    } else if (existingByDigest && existingByDigest.nameKey === nameKey) {
      action = "unchanged";
    } else {
      action = "update"; // rename or code rotation (confirmed by explicit import confirm)
    }

    teams.push({
      teamName: name,
      teamNameKey: nameKey,
      codeDigest: digest,
      memberCount: group.rows.length,
      registrationIds: group.rows.map((r) => r.registrationId),
      action,
      conflicts,
      warnings: teamWarnings,
      existingTeamId: existingByDigest?.id ?? existingByName?.id,
    });
  }

  // Participant previews.
  const existingByReg = new Map(params.existingParticipants.map((p) => [p.registrationId, p]));
  const existingTeamById = new Map(params.existingTeams.map((t) => [t.id, t]));
  const participants: ParticipantPreview[] = [];
  for (const row of parsedRows) {
    const existing = existingByReg.get(row.registrationId);
    const conflicts: string[] = [];
    if (!existing) {
      participants.push({ registrationId: row.registrationId, teamName: row.teamName, action: "create", conflicts });
      continue;
    }

    const currentTeam = existingTeamById.get(existing.teamId);
    // Determine intended target team identity for this row.
    // - same digest => same team
    // - same nameKey but different digest => code rotation of that named team (allowed with confirmation)
    // - different nameKey and different digest => reassignment (conflict)
    const intendedTeamByDigest = existingTeamByDigest.get(row.teamCodeDigest);
    const intendedTeamByName = existingTeamByNameKey.get(row.teamNameKey);
    const intendedTeam =
      intendedTeamByDigest ??
      (intendedTeamByName && intendedTeamByName.codeDigest !== row.teamCodeDigest ? intendedTeamByName : undefined);

    if (!currentTeam) {
      conflicts.push("Participant's current team could not be resolved.");
    } else if (intendedTeam) {
      if (intendedTeam.id !== currentTeam.id) {
        conflicts.push("Participant is already assigned to a different team; reassignment is not allowed.");
      }
    } else {
      // Intended team is new (created in this import). Participant exists in DB on a different team => reassignment.
      // (If intended team is new, currentTeam must be different.)
      if (currentTeam.codeDigest !== row.teamCodeDigest) {
        conflicts.push("Participant is already assigned to a different team; reassignment is not allowed.");
      }
    }

    const teamUnchanged = !!currentTeam && (
      currentTeam.codeDigest === row.teamCodeDigest ||
      (intendedTeam?.id === currentTeam.id && intendedTeam.codeDigest !== row.teamCodeDigest) // rotation: same team, code will change
    );
    // For rotation, the participant record itself isn't changing team_id; only the team's code changes.
    const same =
      existing.firstName === row.firstName &&
      existing.familyName === row.familyName &&
      (existing.checkinStatusRaw ?? "") === row.checkedIn &&
      (existing.checkinAtRaw ?? "") === row.checkedInAtRaw &&
      (existing.checkinMethodRaw ?? "") === row.checkinMethodRaw &&
      conflicts.length === 0 &&
      teamUnchanged;

    if (conflicts.length > 0) {
      participants.push({ registrationId: row.registrationId, teamName: row.teamName, action: "conflict", conflicts });
    } else if (same) {
      participants.push({ registrationId: row.registrationId, teamName: row.teamName, action: "unchanged", conflicts });
    } else {
      participants.push({ registrationId: row.registrationId, teamName: row.teamName, action: "update", conflicts });
    }
  }

  // Mark row-level conflicts for participant conflicts.
  for (const p of participants.filter((p) => p.action === "conflict")) {
    for (const c of p.conflicts) {
      errors.push({ rowNumber: 0, level: "error", message: `${p.registrationId}: ${c}`, registrationId: p.registrationId });
    }
  }
  // Team-level conflict actions also block import.
  for (const t of teams.filter((t) => t.action === "conflict")) {
    for (const c of t.conflicts) {
      errors.push({ rowNumber: 0, level: "error", message: `Team "${t.teamName}": ${c}` });
    }
  }

  const ok = errors.length === 0;
  const summary = {
    newTeams: teams.filter((t) => t.action === "create").length,
    existingTeams: teams.filter((t) => t.action === "update" || t.action === "unchanged").length,
    unchangedTeams: teams.filter((t) => t.action === "unchanged").length,
    conflictTeams: teams.filter((t) => t.action === "conflict").length,
    newParticipants: participants.filter((p) => p.action === "create").length,
    unchangedParticipants: participants.filter((p) => p.action === "unchanged").length,
    updatedParticipants: participants.filter((p) => p.action === "update").length,
    conflictParticipants: participants.filter((p) => p.action === "conflict").length,
    invalidRows: errors.filter((e) => e.rowNumber > 0).length,
  };

  return { ok, fileSha256, totalRows: parsedRows.length, columns: header, errors, warnings, teams, participants, summary, _rows: parsedRows };
}

function emptyPreview(fileSha256: string, columns: string[], errors: RowIssue[], warnings: RowIssue[]): ImportPreview {
  return {
    ok: false,
    fileSha256,
    totalRows: 0,
    columns,
    errors,
    warnings,
    teams: [],
    participants: [],
    summary: {
      newTeams: 0, existingTeams: 0, unchangedTeams: 0, conflictTeams: 0,
      newParticipants: 0, unchangedParticipants: 0, updatedParticipants: 0, conflictParticipants: 0,
      invalidRows: errors.filter((e) => e.rowNumber > 0).length,
    },
    _rows: [],
  };
}

export function toPublicPreview(preview: ImportPreview) {
  // Never expose _rows (contains normalized team codes / digests are internal but codes are present).
  const { _rows, ...rest } = preview;
  void _rows;
  return {
    ...rest,
    teams: rest.teams.map(({ codeDigest, ...t }) => {
      void codeDigest;
      return t;
    }),
  };
}
