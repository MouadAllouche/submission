# CSV_IMPORT_SPEC (v1, Slice 00)

Input file name: `accepted_teams_checkin - accepted_teams_checkin.csv`. No personal data is reproduced here.

## 1. Actual schema (inspected)
Encoding UTF-8, comma separated, header in row 1. 8 columns:

| Column | Meaning | Observed format |
|---|---|---|
| Registration ID | Unique participant key | `KOD-2026-` + 6 hex chars (15 chars). Unique in all rows |
| First Name | Participant given name(s) | Free text, max 20 chars seen |
| Family Name | Participant family name | Free text, max 15 chars seen |
| Team Name | Display name of the team | Free text, may contain spaces, digits, symbols (e.g. one name contains `$`) |
| team_code | Shared team secret | `XXXX-XXXX`, uppercase letters and digits (9 chars) |
| Checked In | Check-in flag | Value `done` on every row |
| Checked In At | Check-in date | One ambiguous date format (`12/3/2026`, day/month order unclear) |
| Check-in Method | How they were checked in | `qr` or `manual` |

## 2. Findings (counts only)
- 64 data rows, 16 teams, exactly 4 participants per team.
- 16 distinct team codes. Each code maps to one team name and each team name to one code (no conflicts, no duplicates, no case-insensitive name clashes).
- No empty cells. No leading/trailing spaces.
- 2 cells contain invisible Unicode direction marks (U+200E/U+200F) copied from other sources. Must be stripped on import.
- Some rows may have given/family names in swapped order. Cannot be fixed automatically. Show names as stored.
- All rows are already checked in, so check-in status cannot distinguish anything and must not drive eligibility (D-18).
- No email or phone columns exist.
- Team size 4 is observed, NOT a rule: do not enforce it, only warn when different.

## 3. Mapping to the platform
- Team = one distinct (normalised Team Name, normalised team_code) pair. Participant = one row, keyed by Registration ID.
- No account per participant. `team_code` is the shared authentication secret of the team.
- Stored code: never plaintext (D-17). Only the HMAC-SHA-256 digest is stored, with a UNIQUE constraint, key `TEAM_CODE_HMAC_KEY` from environment secrets (D-25, O-01 resolved).
- Check-in columns: parsed for validation, not used for access (O-02).

## 4. Normalisation (before validation)
1. Remove the BOM and the invisible direction marks U+200E and U+200F (the ones found in this CSV). Other invisible characters are reported as warnings, not removed (F-06).
2. Trim leading and trailing whitespace.
3. `team_code`: apply ONLY the code normalisation from D-25/D-38: trim leading/trailing whitespace, remove U+200E/U+200F, then stop. Preserve capitalisation and hyphens; do NOT collapse internal whitespace; do NOT apply Unicode NFC/NFKC; do NOT change any other character. Codes are case-sensitive and hyphen-sensitive.
4. Team names (display text): do NOT collapse whitespace or force Unicode NFC; keep the text as stored after steps 1-2. For duplicate detection only, compare a separate derived `name_key` case-insensitively (and whitespace-collapsed only in that key), never mutating the stored display name.

## 5. Validation rules
Errors (block import):
- Missing required column: Registration ID, First Name, Family Name, Team Name, team_code.
- Empty required value.
- Duplicate Registration ID.
- One team_code used by more than one normalised team name.
- One team name (case-insensitive) used with more than one team_code.
- Malformed row (wrong number of fields) or unreadable encoding.

Warnings (shown in preview, do not block):
- Registration ID or team_code not matching the observed patterns.
- Team size different from 4.
- Same person name twice in one team.
- Unknown extra columns (ignored).
- Check-in columns unparseable.

## 6. Import behaviour
1. Upload -> parse in memory -> **preview** (counts, new/changed/unchanged, errors, warnings). Nothing is saved.
2. Admin confirms -> single database transaction -> audit log entry (who, when, file SHA-256, counts). The raw CSV is not kept unless an admin setting says so.
3. **Safe re-import** (idempotent): same file twice changes nothing. Matching: participants by Registration ID, teams by team-code digest (D-25).
4. Never delete automatically. Teams or participants missing from a later file are only flagged. Anything with submissions is never removed by import.
5. A code change for an existing team is a rotation: needs explicit admin confirmation, old code stops working, audit logged.
6. A team rename is a normal update, audit logged.
7. Plain codes appear only in the admin's uploaded file and never in logs, API responses, errors or the audit log.
8. The digest depends on `TEAM_CODE_HMAC_KEY`. If the key changes, no import can match existing digests: all codes must be reset (F-03). Admin code reset replaces the digest and shows the new code once.

## 7. Tests the implementation must have (for later slices)
Valid file; leading/trailing whitespace and U+200E/U+200F variants give the same digest; a lowercase variant, a hyphenless variant, and a variant with internal whitespace collapsed all give a DIFFERENT digest (case/hyphen/internal-whitespace sensitive, D-38); duplicate digest rejected by the UNIQUE constraint; missing column; duplicate ID; code shared by two teams; one team two codes; other invisible characters warned not removed; BOM; re-import with no change; re-import with a rename; re-import with a rotated code; team removed from file.
