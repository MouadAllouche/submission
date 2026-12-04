# DATABASE (Slice 04, v1)

PostgreSQL via Prisma 7 (`@prisma/adapter-pg`, `prisma.config.ts`; verify exact setup against Prisma 7 docs at implementation). snake_case columns via `@map`. All times `timestamptz` (UTC). Primary keys: uuid. This is a logical design; the Prisma schema is written by the build prompts.

| Table | Key columns | Notes |
|---|---|---|
| teams | id, name, name_key (lowercase for duplicate detection), code_digest (bytea/text, **UNIQUE**), created_at, updated_at | Never a plaintext code (D-17/D-25) |
| participants | id, team_id FK, registration_id **UNIQUE**, first_name, family_name, checkin_status_raw, checkin_at_raw, checkin_method_raw | Check-in columns informational only (D-34): raw text, no parsed date, never read by authorisation or eligibility code |
| staff_users | id, email UNIQUE, name, password_hash (Argon2id), role enum(admin, business, marketing, technical), active | |
| sessions | id, token_hash UNIQUE, subject_type (team/staff), team_id?, staff_id?, expires_at, created_at | |
| submission_period | singleton row: opens_at?, closes_at?, activated bool default false, timezone default 'Africa/Algiers', updated_by, updated_at | Null dates + activated=false = submissions disabled (D-31) |
| submissions | id, team_id UNIQUE FK, github_url?, design_url?, updated_at | The two link deliverables |
| deliverable_files | id, team_id FK, kind enum(marketing, business, evidence), original_filename, stored_name/storage_key, size_bytes **bigint**, sha256, mime default application/pdf, status enum(active, replaced), uploaded_at | Row created only after validation and atomic move. Unique partial index: one `active` row per (team_id, kind). CHECK size_bytes > 0 AND <= 20971520 |
| score_criteria (or constants) | key enum(business, validation, marketing, technical), max_points | 50, 5, 20, 25 = 100 |
| scores | id, team_id FK, criterion, points, evaluator_id FK staff, comment?, updated_at | UNIQUE (team_id, criterion). CHECK points between 0 and criterion max (also checked in app). `validation` written only by a Business mentor (D-35) |
| ranking_publication | singleton: published bool, published_at, published_by | D-10 |
| github_checks | id, team_id FK, status enum(pending, verified, post_deadline_changes, inconclusive, failed), initial_sha?, final_sha?, pushed_at_seen?, details jsonb, checked_at | D-16, D-27 (initial SHA informational) |
| github_deliveries | delivery_id PK (`X-GitHub-Delivery`), team_id?, received_at, processed_at | Idempotency |
| import_runs | id, admin_id, file_sha256, counts jsonb, created_at | CSV audit |
| audit_log | id, actor_type, actor_id, action, target, meta jsonb (no secrets), created_at | |
| rules_versions (PROPOSED, P-07) | id, version, body, published_at; team acknowledgements | Not final |

## Constraints and rules
- `code_digest` UNIQUE; lookup by digest only. Digest depends on `TEAM_CODE_HMAC_KEY` (F-03).
- Sizes always bigint bytes; display `20 MiB`. Boundary tests: 20,971,520 ok, 20,971,521 rejected, per kind.
- Replacing a file: new row active, old row replaced, in one transaction; old blob deleted after commit.
- Import never deletes teams/participants; submissions block removal.
- Scores total = SUM(points) per team <= 100 by construction.
- Migrations via Prisma Migrate only; the shadow database must differ from the main one (Prisma 7.10.1 refuses otherwise).
- Backups: database plus `uploads` volume; the HMAC key is backed up separately and never with the DB dump.
