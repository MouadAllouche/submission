# PROGRESS

Single source of truth for current state and next action. Update after every milestone. Keep it short.

## Current checkpoint
- **Date:** 2026-12-05
- **Phase:** Optional evidence PDF + login rate-limit removal implemented and tested locally. No unrelated milestones started.
- **Blocker:** Owner review of this change.
- **Next action:** Owner reviews the acceptance report for the optional evidence PDF and login rate-limit removal.

## Update — Optional evidence PDF & login rate-limit removal (2026-12-05)

Status: implemented and tested locally, then committed locally. Scope limited to the two requested changes; no scoring limits, ranking calculations, GitHub verification, deployment, or Cloudflare configuration changed.

### Deliverable rules (supersedes the prior five-required rule)
- **Mandatory (4):** GitHub repository URL, design system + UI/UX URL, marketing strategy PDF, business document PDF.
- **Optional (1):** Problem-validation evidence PDF.
- A team is **Fully submitted** when all four mandatory deliverables are present, even if the evidence PDF is absent. Missing evidence never makes a team incomplete.
- Evidence upload and replacement remain available while the submission period is open. If present, the Business mentor can access it through the existing authorized `/api/files/[id]` workflow and use it for the 0–5 validation score.
- Scoring is unchanged: Business 50 + validation 5 + Marketing 20 + Technical 25 = 100. Uploading the evidence PDF awards no points by itself, and missing evidence awards no automatic points.
- Admin dashboard counts "Fully submitted" as 2 links + 2 mandatory PDFs. Admin team detail shows a per-deliverable checklist with the evidence PDF marked optional and its own submitted/not-submitted indicator.
- Participant-facing copy (home, guidelines, team portal) and mentor labels now distinguish mandatory deliverables from the optional evidence PDF.

### Login rate limiting removed
- Removed the in-process login limiters (IP, team-code digest, staff email) and deleted `src/lib/auth/rate-limit.ts`.
- Team and staff login no longer return HTTP 429 from the removed application mechanism. Tests run 12 repeated failed attempts, receive only 401, and then confirm a valid login still succeeds.
- Preserved: team-code HMAC verification and D-38 normalization, Argon2id password verification, generic authentication errors, session creation/expiration/revocation, CSRF and same-origin checks, role-based authorization, and secure production session cookies.
- **Security implication (explicit):** removing application-level rate limiting reduces protection against brute-force and credential-guessing attacks. Login security is **not** unchanged in that respect. Any edge/WAF rate limiting is outside this change and is not claimed as implemented.

### Files changed
- `src/lib/upload/completeness.ts` (new single source of truth) and `src/lib/upload/completeness.test.ts` (new).
- `src/lib/upload/submission-service.ts`, `src/app/api/admin/overview/route.ts`, `src/app/api/admin/teams/[teamId]/route.ts`.
- `src/app/api/auth/team-login/route.ts`, `src/app/api/auth/staff-login/route.ts`; deleted `src/lib/auth/rate-limit.ts`.
- `src/components/participant/team-portal-client.tsx`, `src/components/admin/admin-dashboard.tsx`, `src/components/admin/admin-teams-manager.tsx`, `src/components/mentor/mentor-dashboard.tsx`.
- `src/app/page.tsx`, `src/app/guidelines/page.tsx`.
- Tests: `src/lib/upload/upload.test.ts`, `src/lib/admin-dashboard.test.ts`, `src/lib/auth/auth.test.ts`, `e2e/participant-portal.spec.ts`.

### Commands run and results
- `npm run typecheck` — PASS.
- `npm run lint` — PASS (0 errors; 8 pre-existing warnings only in `.agents/skills/hallmark/scripts/*`).
- `npm test` — PASS (14 test files, 148 tests).
- `npm run build` — PASS.
- `npx playwright test --reporter=line` — PASS (10 tests).
- Targeted headless browser check — PASS: home and guidelines show the mandatory/optional copy; admin login works; the admin team-management completeness panel renders with the evidence-optional label; 0 horizontal overflow and 0 console errors.
- Database safety: tests used the dedicated `kodikos_test` database only; the existing guard verified the database name before destructive cleanup. Local test-DB table ownership was reassigned from `mouad` to `kodikos_app` so Prisma migrations could run; development data was not touched.

### Known limitations
- No application-level login brute-force mitigation remains (intentional per request); external edge/WAF controls are not part of this change and were not verified.
- Browser coverage includes the Playwright suite plus a targeted headless check of the admin team-management completeness panel. Authenticated team and mentor screens are covered by integration tests and code review, not a full manual click-through.



## Milestone 12 — Public Rankings / Leaderboard (2026-12-04)

Status: implemented and tested locally (not committed at time of writing this section).

### Scope
- Public leaderboard page + admin publish/unpublish controls using existing scoring/ranking-publication models. No new scoring rules, no deployment/Docker changes, no unrelated M1–M11 refactors.

### Files created / changed
- `src/lib/rankings.ts` — ranking computation (competition ranking 1,1,3), publication state get/set (admin-audited), public leaderboard query (approved fields only).
- `src/app/rankings/page.tsx` — public rankings page (no auth). Shows unavailable state when unpublished; shows leaderboard only when published. Generic metadata; dynamic render via `connection()` inside Suspense (Next 16 cacheComponents-compatible).
- `src/app/api/admin/rankings/publication/route.ts` — admin-only GET/POST publication state (CSRF on POST, server-side admin authZ).
- `src/components/admin/admin-dashboard.tsx` — added admin publication control card/button and public rankings nav link (reused existing dashboard).
- `src/lib/rankings.test.ts` — Vitest tests for sorting/ties, missing-score zeros, max total 100, approved-fields-only, publication toggle, admin-only authorization.
- `e2e/rankings.spec.ts` — Playwright smoke test for public rankings page (accessible, unpublished state does not expose leaderboard table).
- `PROGRESS.md` — this entry.

### Behavior / rules
- Public leaderboard displays only: rank, team name, business (0-50), validation (0-5), marketing (0-20), technical (0-25), total (0-100).
- Totals computed from existing score records; missing criteria count as zero; existing score limits preserved (M10 rules unchanged).
- Sorting: total descending. Tie handling: competition ranking (equal totals share rank; next rank skips, e.g. 1,1,3).
- Rankings hidden until explicitly published. Unpublishing hides public leaderboard immediately. Publication toggle is admin-only and audited.
- No unpublished ranking data exposed via APIs/server components/page source/metadata (public page renders unavailable state; no public ranking API; admin API requires admin session).
- No participant names/registration IDs/emails/team codes/mentor info/internal feedback/audit records/GitHub secrets/submission docs/private URLs exposed.

### Commands run and results
| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS (after removing 2 unused test vars) |
| `npm test` | PASS — 13 files / 138 tests passed (includes ranking tests; existing suites remain passing) |
| `npm run build` | PASS (includes `/rankings` and admin publication API) |
| `npx playwright test --reporter=line` | PASS — 10/10 (existing 9 + rankings smoke) |

### Known limitations
- No DB migration added (reused existing `ranking_publication` singleton model) — none needed.
- Public page uses dynamic server rendering (`connection()` + Suspense) so publication state changes take effect immediately.
- No E2E test for admin publish/unpublish click flow (covered by Vitest route/service tests; Playwright smoke covers public unpublished state).
- Leaderboard includes all teams (including zero-score teams) when published; this matches "missing criteria count as zero" and keeps output simple/public-safe.
- Real GitHub production integration still not tested.

## Milestone 11 — Minimal Admin Dashboard (2026-12-04)

Status: implemented and tested locally (not committed at time of writing this section).

### Scope
- Minimal admin dashboard/overview + submission period management + mentor/staff account management. Reused existing admin team-management interface (`/admin/teams`), existing GitHub review/re-verify actions, existing scoring/admin correction mechanism, existing auth/authZ/session/DB models. No public leaderboard/rankings, no deployment/Docker changes, no new configurable scoring system.

### Files created / changed
- `src/app/admin/page.tsx` — admin-only server-gated dashboard page (staff admin session required).
- `src/components/admin/admin-dashboard.tsx` — client dashboard UI (overview cards, period form, GitHub summary, mentor/staff management, evaluation overview table with links to team management).
- `src/app/api/admin/overview/route.ts` — admin-only overview stats API (teams/submissions/period/github/evaluation/team score rows).
- `src/app/api/admin/submission-period/route.ts` — admin-only period GET/POST (configure opens/closes, activate/deactivate, server-side validation, audit log).
- `src/app/api/admin/staff/route.ts` — admin-only staff list/create mentor accounts (business/marketing/technical), generates temporary password shown once, no password hash exposure.
- `src/app/api/admin/staff/reset-password/route.ts` — admin-only mentor/staff password reset, revokes staff sessions, temporary password shown once, audited.
- `src/components/admin/admin-teams-manager.tsx` — small reuse enhancement: nav link to overview + supports opening team via `?team=` query param.
- `src/lib/admin-dashboard.test.ts` — Vitest tests for admin-only access, period management, mentor management, overview stats/evaluation overview.
- `PROGRESS.md` — this entry.

### Behavior / rules
- Admin-only access enforced server-side on `/admin` page and all new admin APIs (`requireAdminSession`).
- Mutating admin routes enforce same-origin CSRF.
- Submission period updates validate date window and reject activation when not configured; status derived by existing server-side period rules (`getSubmissionPeriodInfo`/state).
- Mentor management lists staff without password hashes; creates mentor accounts (business/marketing/technical) with generated temporary password returned once; password reset generates temporary password once and revokes existing staff sessions; actions audited.
- Evaluation overview shows per-team 4 categories + total /100 and progress; detailed inspection/correction remains in existing admin team management (audited score correction path).
- GitHub verification summary shown in overview; manual review/re-verify reused in existing Team management UI (no duplicate implementation).

### Commands run and results
| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm test` | PASS — 12 files / 132 tests passed (includes admin dashboard tests; existing suites remain passing) |
| `npm run build` | PASS (includes `/admin` and new admin API routes) |
| `npx playwright test --reporter=line` | PASS — 9/9 existing smoke checks |

### Known limitations
- No public leaderboard/rankings (Milestone 12). No deployment/Docker changes.
- Admin dashboard E2E browser flow not added (covered by Vitest route/service tests + existing Playwright smoke).
- Staff account management is minimal (create mentor accounts + reset password); no deactivate/edit role UI, no admin-account creation UI.
- Overview "submissions" metric is computed from current submission links + active deliverable files (simple completion heuristic).
- Real GitHub production integration still not tested.

## Milestone 10 — Evaluation & Scoring (2026-12-04)

Status: implemented and tested locally (not committed at time of writing this section).

### Scope
- Role-specific scoring in existing mentor portals + admin score breakdown/correction in existing admin team-management area. No public leaderboard/rankings, no complete admin dashboard.

### Scoring model (enforced)
- Business: 0-50 (business mentor)
- Problem validation: 0-5 (business mentor, based on Problem-Validation Evidence PDF; upload alone awards no points)
- Marketing: 0-20 (marketing mentor)
- Technical: 0-25 (technical mentor)
- Total max 100 (by per-criterion maxima). Server-side validation; DB CHECK constraints also enforce ranges/role-criterion mapping.

### Files created / changed
- `src/lib/scoring.ts` — score constants/validation, role-criterion ownership, total calculation, upsert with audit history, team breakdown/own-score queries.
- `src/app/api/scores/route.ts` — POST score save (staff-only, CSRF same-origin, server-side role/points validation, admin override allowed/audited).
- `src/components/mentor/score-form.tsx` — client evaluation form (own criteria only, optional short feedback, save/refresh).
- `src/components/mentor/mentor-dashboard.tsx` — shows evaluation form + own submitted scores on mentor team detail.
- `src/app/mentor/business/[teamId]/page.tsx`, `src/app/mentor/marketing/[teamId]/page.tsx`, `src/app/mentor/technical/[teamId]/page.tsx` — load/pass own role scores.
- `src/app/api/admin/teams/[teamId]/route.ts` — includes score breakdown for admin view.
- `src/components/admin/admin-teams-manager.tsx` — shows score breakdown/total and admin correction controls (audited via /api/scores).
- `src/lib/scoring.test.ts` — Vitest scoring tests.
- `PROGRESS.md` — this entry.

### Behavior / rules
- Mentors can save/update only assigned criteria; cross-role writes denied server-side (403).
- Score updates overwrite current row (unique team+criterion) and record previous value in audit_log meta (`score.create`/`score.update` or `score.override*` for admin), preserving history.
- Evaluator identity/role and timestamps stored on score row (`evaluator_id`, `evaluator_role`, `created_at`, `updated_at`).
- Admin can view full breakdown and perform authorized corrections through same audited endpoint.
- No public leaderboard/ranking page.

### Commands run and results
| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm test` | PASS — 11 files / 123 tests passed (includes scoring tests; existing suites remain passing) |
| `npm run build` | PASS |
| `npx playwright test --reporter=line` | PASS — 9/9 existing smoke checks |

### Known limitations
- No public leaderboard/rankings (Milestone 11+). No complete admin dashboard.
- Score history is preserved in audit_log metadata (not a separate score_history table); current score row holds latest evaluator/timestamp.
- No E2E browser test for mentor/admin score submission flow (service/API covered by Vitest; existing Playwright smoke still passes).
- Real GitHub production integration still not tested.

## Milestone 9 — Mentor Portals (2026-12-04)

Status: implemented and tested locally (not committed at time of writing this section).

### Scope
- Read-only mentor portals (business/marketing/technical) using existing staff auth/session system + existing file download/GitHub verification services. No scoring/evaluation forms/feedback/calculation/validation points/rankings. No complete admin dashboard. No participant upload/auth changes.

### Files created / changed
- `src/app/login/page.tsx` — authenticated staff now redirected to role destination (admin/mentor portal); team redirect preserved.
- `src/components/mentor/staff-login-form.tsx` — staff login UI using existing `POST /api/auth/staff-login` + `GET /api/me` for role redirect.
- `src/app/mentor/login/page.tsx` — staff login page; redirects already-authenticated staff/team appropriately.
- `src/lib/mentor/data.ts` — server-side role-scoped mentor data projections (no participant personal/check-in fields; no cross-role resources).
- `src/components/mentor/mentor-dashboard.tsx` — shared mentor dashboard/detail UI (search, list, detail, status badges, empty states, logout).
- `src/app/mentor/business/page.tsx` + `src/app/mentor/business/[teamId]/page.tsx` — business mentor list/detail (server role gate).
- `src/app/mentor/marketing/page.tsx` + `src/app/mentor/marketing/[teamId]/page.tsx` — marketing mentor list/detail (server role gate).
- `src/app/mentor/technical/page.tsx` + `src/app/mentor/technical/[teamId]/page.tsx` — technical mentor list/detail (server role gate).
- `src/components/participant/logout-button.tsx` — optional `redirectTo` prop (default `/login` preserved); mentor pages use `/mentor/login`.
- `src/app/api/files/[id]/route.ts` — added audit log for denied file-download access (`file.download.denied`, no document content/path).
- `src/lib/mentor/mentor.test.ts` — Vitest role-matrix/projection tests.
- `e2e/mentor-portals.spec.ts` — Playwright smoke checks for staff login + unauthenticated mentor route access-required.
- `PROGRESS.md` — this entry.

### Role-specific resource permissions (enforced server-side)
- **Business mentor:** team name, business PDF, evidence PDF, relevant submission timestamps/status. No marketing PDF, no design URL, no GitHub URL/verification.
- **Marketing mentor:** team name, design system/UI/UX URL, marketing PDF, relevant submission timestamps/status. No business/evidence PDFs, no GitHub URL/verification.
- **Technical mentor:** team name, GitHub URL, repo owner/name, installation status/id (from latest check), verification status, last verification timestamp, default branch, initial/final SHA (informational), activity evidence summary/post-deadline items. No PDFs, no design URL (except not exposed), no secrets/raw webhook payloads.
- **Admin:** unchanged (existing permissions preserved).
- **Team:** unchanged; cannot access mentor routes (access-required page shown) and cannot access other teams' files (existing download guard).
- File downloads remain enforced by `getAuthorizedFileForDownload()` in `src/lib/upload/submission-service.ts` (role matrix + team ownership; generic 404 on unauthorized).

### New endpoints
- None. Mentor portals use server-rendered pages + existing APIs (`/api/auth/staff-login`, `/api/auth/logout`, `/api/me`, `/api/files/[id]`).

### Commands run and results
| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm test` | PASS — 10 files / 114 tests passed (includes new mentor role-matrix/projection tests; existing suites remain passing) |
| `npm run build` | PASS (mentor routes present) |
| `npx playwright test --reporter=line` | PASS — 9/9 tests (existing 5 + 4 new mentor smoke checks) |

### Known limitations / not fully tested
- Real GitHub production integration not tested (mocked/synthetic fixtures only in prior milestone). Technical portal displays stored verification evidence/status; no live GitHub claim is made.
- Browser E2E covers staff-login render and unauthenticated mentor-route access-required only. Full DB-seeded browser flows (real mentor login+redirect per role, dashboard search/detail with seeded data, authorized PDF download click, logout session invalidation in browser, dark/light visual check) were **not automated**.
- Mentor pages show access-required cards for unauthenticated/wrong-role users (generic, no resource leak) rather than redirecting to login.
- No scoring/evaluation forms/feedback/calculation/ranking/admin dashboard (out of scope).

## Milestone 8 — GitHub Repository Verification (2026-12-04)

Status: implemented and tested locally (not committed at time of writing this section).

### Scope
- GitHub App-based repository verification (webhook + activity reconciliation) + minimal admin review/re-verify in existing admin team-management area. No mentor dashboards, no scoring, no public rankings, no full admin dashboard, no participant upload/auth changes.

### Files created / changed
- `src/lib/github/config.ts` — env config (`GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, optional `GITHUB_APP_SLUG`); no secrets logged/stored in DB.
- `src/lib/github/repo.ts` — strict GitHub repo URL parsing/identity validation (github.com only, owner/repo format, no creds/ports/path tricks).
- `src/lib/github/signature.ts` — `X-Hub-Signature-256` HMAC-SHA256 verification over raw body using timing-safe compare.
- `src/lib/github/app.ts` — GitHub App JWT (RS256) + installation lookup + installation access token + installation repos fetch; GitHub API calls restricted to `https://api.github.com`.
- `src/lib/github/activity.ts` — repo metadata/activity fetch; paginated activity reconciliation via Link `rel="next"` cursors until window around closing covered (bounded pages).
- `src/lib/github/verify.ts` — verification orchestration; stores append-only `GithubCheck` rows with evidence in `details`; classifies pending/verified/post_deadline_changes/inconclusive/failed.
- `src/lib/github/webhook.ts` — webhook validation (signature, delivery id, event type, size limit), dedupe by `github_deliveries` PK (`X-GitHub-Delivery`), safe processing.
- `src/app/api/github/webhook/route.ts` — POST webhook endpoint (raw body signature verification).
- `src/app/api/admin/github/verify/route.ts` — admin-only manual re-verification (CSRF + audited).
- `src/app/api/admin/github/review/route.ts` — admin-only review/outcome record (CSRF + audited).
- `src/app/api/admin/teams/[teamId]/route.ts` — includes latest GitHub check/history + repo/install link info for admin view.
- `src/components/admin/admin-teams-manager.tsx` — minimal GitHub status/evidence/re-verify/review controls in existing admin team detail.
- `src/lib/github/github.test.ts` — Vitest coverage (synthetic/mocked GitHub API + real test DB).
- `.env.example` — added `GITHUB_APP_SLUG`.
- `PROGRESS.md` — this entry.

### GitHub App configuration / permissions (verified by docs; not real-infra tested)
- Auth: GitHub App JWT (RS256, short-lived) -> installation access token (short-lived). Tokens never stored in DB/logs; private key/webhook secret env-only.
- Required permissions (per S35-S37 / local spec): **Contents: Read-only** + **Metadata: Read-only** (mandatory). Sufficient for repo metadata, repo activity (`GET /repos/{owner}/{repo}/activity`), commits head lookup, and `push` webhook subscription. No write scopes.
- Webhook events handled: `push` (primary), `installation`, `installation_repositories`, `repository` (installation/repo access changes), `ping`, `meta` (accepted/recorded). Unknown events ignored (202).
- Installation link: configurable via `GITHUB_APP_SLUG` (`https://github.com/apps/<slug>/installations/new`).

### Webhook / verification behavior
- Signature: `X-Hub-Signature-256` over raw body, HMAC-SHA256, constant-time compare; missing/invalid rejected (401).
- Dedupe/idempotency: delivery persisted with `X-GitHub-Delivery` as `github_deliveries` PK; duplicate deliveries return 200 no-op.
- Oversize payload rejected (5MB guard; GitHub max 25MB noted). Delivery recorded before processing; on processing error delivery remains for reconciliation/manual reverify.
- Verification uses server-provided GitHub timestamps (activity `timestamp`) compared to server closing time (Africa/Algiers-configured period `closes_at`). Initial SHA is informational only.
- Cross-check: repo metadata `pushed_at` used only as corroboration; if `pushed_at` is after closing but no post-deadline activity evidence is found, result is Inconclusive (conflicting/missing coverage).
- Admin manual re-verify and review are CSRF-protected, admin-only, and audited (`github.verify.manual`, `github.review`).

### Activity timestamp findings (documented; based on official docs + local spec)
- `GET /repos/{owner}/{repo}/activity` items include `timestamp` (activity time), `activity_type`, `ref`, `before`, `after`, `actor`, `id`; they do **not** include `pushed_at`. `pushed_at` belongs to repository metadata.
- Push activity timestamp is the source for pre/post-deadline comparison; webhook delivery time is not treated as push time.
- Pagination uses Link cursors (`before`/`after` cursor params in links), not timestamp filters.

### Verification states
- `pending` — no URL/not yet final or pre-closing informational snapshot.
- `verified` — after closing, no post-deadline activity detected in checked window and no conflicting metadata signal.
- `post_deadline_changes` — activity timestamp strictly after closing detected; review required.
- `inconclusive` — missing installation/not included, config missing, API/permission/rate-limit/network failure, missing/conflicting timestamps/coverage; no penalty.
- `failed` — definitive negative (e.g., repo confirmed missing/inaccessible via installed app path).

### DB changes
- **No migration.** Reused existing `github_checks` and `github_deliveries` tables; evidence stored in `github_checks.details` JSON.

### Commands run and results
| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm test` | PASS — 9 files / 105 tests passed (existing suites + new GitHub tests) |
| `npm run build` | PASS |
| `npx playwright test --reporter=line` | PASS — 5/5 existing safe E2E checks |

### Outstanding issues / real-infrastructure tests not performed
- **Not tested against real GitHub App / real repository / real webhook deliveries.** All GitHub API/webhook cases were synthetic/mocked.
- No background retry worker for failed webhook processing; delivery is recorded and admin manual re-verify/reconciliation can recover.
- Installation/removal events are accepted/recorded; if event cannot be mapped to a team, no automatic team check is triggered (manual re-verify available).
- Activity reconciliation is bounded (max pages) and uses repo `pushed_at` only as corroboration; incomplete coverage returns Inconclusive.
- `qpdf` not used (M7 decision remains: `pdfinfo`).
- Mentor dashboards, scoring, public rankings not started.

## Milestone 7 — Submission Management and PDF Uploads (2026-12-04)

Status: implemented and tested locally (not committed at time of writing this section).

### Scope
- Team URL submission/update + 3 PDF uploads + real portal submission status. No GitHub verification, no mentor dashboards, no scoring, no public rankings, no new admin dashboard, no video uploads, no chunked uploads.

### Files created / changed
- `src/lib/upload/constants.ts` — PDF limit (`20_971_520` bytes), deliverable kinds/labels.
- `src/lib/upload/storage.ts` — upload root/tmp/files dirs (`UPLOAD_DIR`), stream-to-temp with byte counting + SHA-256, atomic publish (same-volume rename), temp cleanup, safe path resolution.
- `src/lib/upload/pdf.ts` — real PDF validation (signature `%PDF-`, EOF/startxref markers, Poppler `pdfinfo` structural parse; rejects encrypted/corrupt/truncated/invalid; returns pages). Decision documented below.
- `src/lib/upload/submission-service.ts` — team submission status, URL validation (http/https, GitHub repo URL), upsert links, transactional file record replace (active/replaced history), authorized download lookup.
- `src/app/api/team/submission/links/route.ts` — team-only GET/PUT links; CSRF + session + server-side period-open enforcement; server-side URL validation.
- `src/app/api/team/submission/status/route.ts` — team-only status endpoint.
- `src/app/api/team/files/[kind]/route.ts` — team-only PDF upload (Node route handler): CSRF, session, period-open check, stream-to-temp with size cap, PDF validation, atomic publish, DB transaction, compensation on DB failure, old-blob cleanup, orphan temp cleanup.
- `src/app/api/files/[id]/route.ts` — authorized PDF download (team own / admin / business for business+evidence / marketing for marketing; technical denied); safe headers, no public serving.
- `src/app/team/page.tsx` — server-side loads real team submission + period and renders client portal.
- `src/components/participant/team-portal-client.tsx` — real DB-backed statuses, link save form, PDF upload/replace (XHR progress), download links, completeness indicator, locked/read-only when period not open.
- `src/lib/upload/upload.test.ts` — Vitest integration/route tests (URLs, PDF validation, uploads, boundary, auth, cross-team download, replacement/history, period states, sha256/size/temp cleanup).
- `e2e/participant-portal.spec.ts` — safe Playwright checks (public guidelines, login form, unauthenticated portal gate).
- `.gitignore` — added `uploads/` local storage.
- `PROGRESS.md` — this entry.

### PDF validation choice (F-14 / SECURITY.md / T-04)
- T-04 proposed `qpdf --check`, but `qpdf` is not installed in this environment; Poppler `pdfinfo` (24.02.0) is installed.
- Implemented real structural validation in `src/lib/upload/pdf.ts`: requires `%PDF-` signature, `%%EOF` + `startxref`/`xref` markers, then runs `pdfinfo` and rejects on command/parse errors, encrypted/password-protected files (`Incorrect password` / `Encrypted: yes`), missing pages, or malformed structure. Empty files rejected before parse.
- Verified behavior manually against valid, truncated/corrupt, and encrypted samples (pdfinfo reported errors/encryption as expected). This is a real parser-backed validation (not filename/MIME-only). Limitation: depends on `pdfinfo` binary being present in runtime image (common `poppler-utils` package).

### Storage behavior
- Files stored outside `public/` under `UPLOAD_DIR` (default `./uploads`) with `tmp/` and `files/` on same volume.
- Upload flow: auth + CSRF + period-open server checks -> stream request body to temp file while counting bytes and computing SHA-256 -> reject oversize/empty/invalid -> validate PDF -> atomic rename temp->final (`teamId/kind/uuid.pdf`) -> DB transaction (mark previous active rows replaced, insert new active row) -> on DB failure delete newly published blob and keep previous active record/blob -> delete replaced blobs after commit -> best-effort orphan temp cleanup.
- Previous valid file survives failed/invalid replacement; only one active file per team/kind (DB partial unique index + transaction).

### DB changes
- **None.** Reused existing `submissions` and `deliverable_files` models/migration.

### Commands run and results
| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS (after removing unused imports/var) |
| `npm test` | PASS — 8 files / 92 tests passed (includes existing suites + new upload/URL/period/auth/download tests) |
| `npm run build` | PASS (after removing `runtime="nodejs"` exports incompatible with Next 16 cacheComponents; Node APIs still used) |
| `npx playwright test --reporter=line` | PASS — 5/5 (2 existing + 3 new safe portal/guidelines/login/unauth-gate checks) |

### Outstanding issues / deferred
- Full browser E2E for login->upload->replace->locked-state was not automated against dev DB (would require seeding/mutation outside `kodikos_test`); covered by route/integration Vitest + safe Playwright page checks instead.
- PDF validation uses `pdfinfo` binary (Poppler) rather than proposed `qpdf`; runtime image must include `poppler-utils` (or switch to qpdf/pdf-lib with same policy).
- No in-process per-team upload concurrency lock (DB unique/transaction protects consistency; proposal T-02 not fully implemented).
- GitHub verification, mentor dashboards, scoring, rankings not started.

## Milestone 6 — Participant Portal (2026-12-04)

Status: implemented and tested locally (not committed at time of writing this section).

### Scope
- Participant portal + guidelines only: public landing/access page, public submission-guidelines page, team-code login page, protected authenticated team portal. No actual PDF uploads, no saving GitHub/design URLs, no submission replacement/versioning, no GitHub App verification, no mentor dashboards, no scoring, no public rankings, no new admin dashboard functionality, no new auth mechanisms.

### Files created / changed
- `src/app/page.tsx` — replaced home with public landing/access page (keeps h1 `Kodikos Submission Platform`); links to guidelines and team login.
- `src/app/guidelines/page.tsx` — public (no auth) submission-guidelines page sourced from `SUBMISSION_RULES.md` rules (5 deliverables, 20 MiB per PDF, evidence-PDF video-URL rule, period/deadline/GitHub rule, restrictions).
- `src/app/login/page.tsx` — team login route (server session gate via existing session helper; redirects already-authenticated team session to `/team`).
- `src/components/participant/login-form.tsx` — client login form using existing `POST /api/auth/team-login`; show/hide code, validation, loading/failure states, redirect to `/team`.
- `src/app/team/page.tsx` — protected team portal (server-side). Checks session; unauthenticated users see sign-in required card (no team data); staff sessions are denied (team-only). Loads own team name by session `teamId` and reads submission period from DB.
- `src/components/participant/logout-button.tsx` — logout button calling existing `POST /api/auth/logout`, then redirects to `/login`.
- `src/lib/submission-period.ts` — submission-period DB read + server-side state computation (Not configured / Configured but not activated / Upcoming / Open / Closed), Africa/Algiers formatting.
- `src/lib/submission-period.test.ts` — focused tests for period state computation/formatting.

### Reuse / constraints respected
- Reused existing auth/session/`/api/me`/logout/team-login endpoints and session cookie behavior; no auth implementation changes.
- Reused existing Prisma DB models (`team`, `submissionPeriod`) and Kodikos design system components.
- Team identity from server session only; no client-supplied team IDs. No other teams' data queried/displayed.
- No persistent rules-version acknowledgement added (P-07 remains proposed only).

### Commands run and results
| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS (after removing one unused variable in `submission-period.ts`) |
| `npm test` | PASS — 7 files / 76 tests passed (includes existing Milestone 1-5 tests + new period-state tests) |
| `npm run build` | PASS — `/` and `/guidelines` static; `/login` and `/team` Partial Prerender; APIs dynamic |
| `npx playwright test --reporter=line` | PASS — 2/2 (home heading renders; `/api/health` returns 200 `{"status":"ok","database":"up"}`) |

### Outstanding issues / deferred
- No actual deliverable submission actions (upload/URL save) implemented; portal shows “Not yet submitted” and no active submission controls (by design for Milestone 6).
- No E2E login/portal test added (Playwright suite remains existing smoke tests); access rules are enforced in server-side page code and existing auth tests remain passing.
- Submission period admin configuration UI/activation workflow remains out of scope.
- Mentor dashboards, scoring, ranking publication, GitHub verification remain out of scope.

## Milestone 5 — CSV Import & Team Management (2026-12-04)

Status: implemented and tested locally (not committed at time of writing this section).

### Scope
- Admin-only CSV import + minimal team-management area. No participant submission portal, no full admin dashboard, no scoring/GitHub features.

### Files created / changed
- `src/lib/import/csv.ts` — CSV parser (BOM, quoted fields, commas, escaped quotes), normalization (trim + remove U+200E/U+200F for codes; name key for duplicate detection), validation, grouping, preview builder (`buildImportPreview`), public preview sanitizer.
- `src/lib/import/preview-store.ts` — in-memory preview store (TTL, admin-scoped; no DB persistence of raw CSV).
- `src/lib/import/apply.ts` — transactional import apply (create/update teams+participants, code-rotation session invalidation, idempotent re-import, conflict guard, import_run + audit_log records).
- `src/app/api/admin/import/preview/route.ts` — admin-only CSV upload preview endpoint (no DB mutation).
- `src/app/api/admin/import/confirm/route.ts` — admin-only explicit confirm endpoint (applies stored preview transactionally).
- `src/app/api/admin/import/runs/route.ts` — admin-only import history endpoint.
- `src/app/api/admin/teams/route.ts` — admin-only team list/search endpoint.
- `src/app/api/admin/teams/[teamId]/route.ts` — admin-only team detail + participants endpoint.
- `src/lib/auth/server-session.ts` — server-component session lookup helper (cookies + existing session validation).
- `src/app/admin/teams/page.tsx` — protected admin team-management page (server-side admin gate + Suspense).
- `src/components/admin/admin-teams-manager.tsx` — admin team management UI (list/search/detail/participants/import history/preview/confirm/conflict report/reset-code).
- `src/lib/import/csv.test.ts` — parser/normalization/grouping/conflict tests.
- `src/lib/import/import.behavior.test.ts` — real-DB import behavior + authorization tests.

### DB/schema changes
- **None.** Reused existing Prisma models (`teams`, `participants`, `import_runs`, `audit_log`, `sessions`) and existing auth utilities.

### Security / integrity notes
- Reused existing `normalizeTeamCode()` / HMAC-SHA-256 digest flow (`TEAM_CODE_HMAC_KEY`); no plaintext team codes stored or returned by API responses.
- Preview/confirm APIs are admin-only and CSRF-protected (same-origin/Sec-Fetch-Site). Server-side checks on every operation.
- Raw CSV is not persisted; parsed preview is held in memory briefly (TTL) for explicit confirmation.
- Import apply is transactional; conflict/reassignment guard prevents silent overwrite; code rotation invalidates team sessions.
- Audit/import_run records store counts + file SHA-256 only (no plaintext codes, no unnecessary personal data).

### Commands run and results
| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm test` | PASS — 6 files / 68 tests passed (includes existing Milestone 1-4 tests + new CSV import tests) |
| `npm run build` | PASS — `/admin/teams` Partial Prerender; admin import/team APIs dynamic |
| `npx playwright test --reporter=line` | PASS — 2/2 (home heading + health endpoint) |

### Outstanding issues / deferred
- Preview store is in-memory (single-instance assumption, same as rate limiter); lost on restart.
- Admin UI is minimal team-management only (not full admin dashboard).
- No participant submission portal, no CSV export, no staff account management UI.
- Real organizer CSV not used in tests (synthetic fixtures only).

## Milestone 4 — Kodikos Design System (2026-12-04)

Status: implemented and tested locally (not committed at time of writing this section).

### Scope
- Shared design system / reusable UI foundation only. No participant submission forms, CSV import, mentor/admin dashboards, auth changes, scoring, or GitHub integration.

### Files created / changed
- `src/app/globals.css` — exact Kodikos brand tokens/CSS variables (Deep plum `#35174C`, Purple `#9741DA`, Light purple `#F5ECFB`, White `#FFFFFF`), light/dark semantic theme tokens, focus-visible outline, selection color.
- `src/app/layout.tsx` — no-flash theme init script (`localStorage` + `prefers-color-scheme`), `suppressHydrationWarning`, `ThemeProvider`, `ToastProvider`.
- `src/components/theme-provider.tsx` — theme preference (`system|light|dark`) with localStorage persistence, OS preference detection/reactive updates, DOM class/color-scheme sync.
- `src/components/theme-toggle.tsx` — manual theme toggle (system/light/dark cycle), accessible label/title, hydration-safe mounted rendering.
- `src/components/brand/kodikos-logo.tsx` — replaceable logo component (temporary coding-inspired mark + Kodikos wordmark), `purple`/`white` variants.
- `public/brand/kodikos-logo-purple.svg`, `public/brand/kodikos-logo-white.svg`, `public/brand/README.md` — reserved official logo replacement slots/placeholders.
- `src/components/ui/button.tsx` — existing shadcn/ui button reused (no duplication).
- `src/components/ui/input.tsx`, `textarea.tsx`, `label.tsx` — form controls + labels/hint/error primitives.
- `src/components/ui/select.tsx` — styled native select field.
- `src/components/ui/card.tsx` — card primitives.
- `src/components/ui/dialog.tsx` — Base UI dialog wrapper.
- `src/components/ui/table.tsx` — table primitives.
- `src/components/ui/badge.tsx` — badge variants.
- `src/components/ui/toast.tsx` — toast provider/hook/viewport notifications.
- `src/components/ui/navigation.tsx` — navigation bar/links primitives.
- `src/components/ui/feedback.tsx` — loading/empty/error states.
- `src/components/design-system-showcase.tsx` — non-product design-system showcase exercising components/theme.
- `src/app/page.tsx` — renders showcase (keeps existing h1 text "Kodikos Submission Platform" for existing smoke test).

### Theme / logo decisions
- Dark mode keeps brand identity by using plum-tinted surfaces and brand accent (`#9741DA` ring/chart/accent) with `#F5ECFB` as primary-on-dark for readable contrast.
- Theme default is `system` (OS preference); manual toggle cycles `system -> light -> dark`; preference stored under `kodikos-theme`.
- No-flash script applies resolved theme class before paint.
- Logo component is the canonical replaceable interface; public SVGs are placeholder slots for official assets.

### Commands run and results
| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS (after fixing theme-provider lint rule) |
| `npm test` | PASS — 4 files / 43 tests passed (existing Milestone 1/2/3 tests unchanged) |
| `npm run build` | PASS — `/` static, auth/health/me routes dynamic |
| `npx playwright test --reporter=line` | PASS — 2/2 (home page renders heading "Kodikos Submission Platform"; `/api/health` returns 200 `{"status":"ok","database":"up"}`) |

### Accessibility / responsive checks (code-level + browser smoke)
- Responsive layout classes used (mobile-first grid/flex breakpoints) in showcase and components.
- Semantic/accessible patterns: labels for inputs, `role="alert"` for field/error states, `role="status"`/`aria-live="polite"` for loading/toasts, dialog title/description, keyboard-operable native/button/base-ui controls, visible `focus-visible` ring styles, disabled states.
- Brand contrast handled via semantic tokens (plum/white primary in light, lavender-on-plum primary in dark, purple accents).
- Real browser render smoke confirmed by Playwright (Chromium). No automated axe audit tool installed.

### Outstanding issues / deferred
- No real browser manual QA across devices/screen readers beyond Playwright smoke and code review.
- Submission flows, CSV import, dashboards, scoring, GitHub integration remain out of scope.

## Milestone 3 — Authentication & permissions (2026-12-04)

Status: implemented, tested locally, committed (`7eae627`).

### Milestone 2 review condition (test DB safety) — VERIFIED
- `src/test/test-db.ts` now allows destructive test setup only for the dedicated `kodikos_test` database name and refuses forbidden names (`kodikos_dev`, `kodikos_prod`, `kodikos_production`, `production`, `postgres`).
- `src/test/global-setup.ts` asserts the target DB name before running `prisma migrate deploy`.
- `src/lib/schema.test.ts` and `src/lib/auth/auth.test.ts` call `assertSafeDatabaseConnection()` before `TRUNCATE`; truncation refuses unless `current_database()` is `kodikos_test`.
- Vitest is configured with `fileParallelism: false` because tests share one real PostgreSQL test database.

### Files created / changed
- `src/lib/auth/team-code.ts` — D-38 normalization (trim + remove only U+200E/U+200F), HMAC-SHA-256 digest, code generator.
- `src/lib/auth/password.ts` — Argon2id hash/verify (OWASP baseline m=19456,t=2,p=1).
- `src/lib/auth/session.ts` — opaque token, SHA-256 token hash storage, cookie config, create/get/revoke/expiry (team 24h abs/12h idle; staff 12h abs/2h idle).
- `src/lib/auth/rate-limit.ts` — in-process fixed-window limiter (IP + digest/email buckets).
- `src/lib/auth/csrf.ts` — same-origin / Sec-Fetch-Site check for mutating requests.
- `src/lib/auth/guards.ts` — server-side session/team/staff/admin guards (default deny).
- `src/lib/auth/audit.ts` — audit log helper (no secrets).
- `src/app/api/auth/team-login/route.ts` — team login (generic errors, rate limited).
- `src/app/api/auth/staff-login/route.ts` — staff login (Argon2id, generic errors, rate limited).
- `src/app/api/auth/logout/route.ts` — logout + session revocation + cookie clear.
- `src/app/api/admin/teams/reset-code/route.ts` — admin-only code reset; replaces digest, invalidates team sessions, audits, returns new code once.
- `src/app/api/me/route.ts` — authenticated session identity endpoint (no secrets) for server-side auth verification.
- `src/lib/auth/auth.test.ts` — real-DB auth/permission tests.
- `vitest.config.ts` — sequential DB test execution.
- `src/test/test-db.ts`, `src/test/global-setup.ts`, `src/lib/schema.test.ts` — destructive-operation safety guards.

### Commands run and results
| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm test` (`vitest run`) | PASS — 4 files / 43 tests passed (includes Milestone 1 + schema + new auth tests) |
| `npm run lint` | PASS |
| `npm run build` | PASS — routes: `/api/auth/team-login`, `/api/auth/staff-login`, `/api/auth/logout`, `/api/admin/teams/reset-code`, `/api/me`, `/api/health` dynamic |

### Security notes
- Team codes are normalized per D-38 and stored only as HMAC-SHA-256 digests; plaintext codes are never stored.
- Staff passwords use Argon2id; password hashes and session tokens are never returned by API responses.
- Session identity comes from server-side session lookup only; client-supplied team IDs/roles are not trusted for identity.
- Login responses are generic; no passwords/codes/session tokens are logged.
- Rate limiting is in-process (single-instance limitation, per T-02 note).
- CSRF protection uses SameSite cookie + Origin/Sec-Fetch-Site checks on mutating routes.

### Outstanding issues / deferred
- No submission forms, dashboards, CSV import UI, scoring, or GitHub routes (out of scope).
- Rate limiter is in-process only; distributed store deferred if multi-instance deployment is introduced.
- Login attempt counting is conservative (counts attempts, not only failed attempts) — safe but stricter than the minimum.
- No email delivery / password reset flow for staff (not requested).
- Real-infrastructure checks (Tunnel/GitHub/OpenScaler) remain pending later milestones.

## Milestone 1 — Foundation & dependencies (2026-12-04)

Status: implemented, tested locally, committed (`d4f6736`). Not yet pushed (no remote).

### Exact versions installed

| Package | Version |
|---|---|
| Node.js (runtime) | 24.22.1 |
| npm | 11.19.1 |
| Next.js | 16.5.0 |
| React / React DOM | 19.3.1 |
| TypeScript | 5.9.3 (strict) |
| Prisma CLI (`prisma`) | 7.10.1 |
| `@prisma/client` | 7.10.1 |
| `@prisma/adapter-pg` | 7.10.1 |
| Tailwind CSS | 4.3.3 |
| shadcn/ui CLI | 4.24.1 (preset `base-nova`) |
| Zod | 4.6.7 |
| React Hook Form | 7.92.0 |
| `@node-rs/argon2` | 2.2.2 |
| Vitest | 5.1.2 |
| Playwright (`@playwright/test`) | 1.65.2 |
| PostgreSQL (server) | 16.15 |
| Docker | 29.1.3 |
| OpenCode | 2.3.0 |

### Official-doc verification (pre-install)
- Prisma 7 requires Node >= 20.19.0 (recommended 22.x) and TypeScript >= 5.4, ESM (`"type": "module"`), the `prisma-client` generator with a required `output`, a driver adapter (`@prisma/adapter-pg`), and `prisma.config.ts` (S47/S48).
- Next.js 16.5 requires Node >= 20.9 (S49). No documented incompatibility with Prisma 7.10.1; co-install and build smoke test passed.

### Configuration decisions made during the milestone
- `@types/node` bumped `^20` -> `^24`: Vitest 5 requires `@types/node` `^22.0.0 || >=24.0.0`; runtime is Node 24.22.1.
- Local PostgreSQL uses Unix-socket peer auth (`postgresql://mouad@/kodikos_dev?host=/var/run/postgresql`); `.env` is gitignored.
- Next 16.5 enables Cache Components, which rejects route segment config; removed `runtime`/`dynamic` exports. The health route is still dynamic because it queries the DB.
- Prisma generates to `src/generated/prisma` (gitignored) via a `postinstall` hook.

### Commands run and results
| Command | Result |
|---|---|
| `npm install` then `npm ci` | success; lockfile (`package-lock.json`) created and committed |
| `npx prisma generate` | success — Prisma Client 7.10.1 |
| `npm run typecheck` (`tsc --noEmit`) | PASS (strict) |
| `npm run lint` (`eslint`) | PASS |
| `npm test` (`vitest run`) | 2 files / 2 tests passed (Argon2id hash+verify; live Prisma `SELECT 1`) |
| `npm run build` (`next build`) | PASS — `/` static, `/api/health` dynamic |
| `npm run test:e2e` (`playwright test`) | 2 tests passed (browser launch + health 200) |
| `curl /api/health` on `next start` | `HTTP/1.1 200 OK`, body `{"status":"ok","database":"up"}` |
| `opencode debug config` | parses `opencode.jsonc` (schema `https://opencode.ai/config.json`) |
| `git check-ignore` | `.env`, `node_modules`, `.next`, `src/generated` all ignored |

### Outstanding issues / deferred
- Running Node is 24.22.1 while Prisma recommends 22.x; satisfies documented minimums. Exact Node 22 LTS Docker image tag deferred to the deployment milestone.
- `@types/node` is `^24` (not `^20`) because of Vitest 5 peer requirement.
- `npm ci` prints a Prisma 8.0.0-rc notice; intentionally ignored (Prisma 8 is a release candidate).
- Playwright downloaded a fallback `ubuntu24.04-x64` build because Mint is not officially supported; tests passed.
- No real migrations/schema yet (Milestone 2). `prisma generate` runs against a datasource with no models.
- Real infra (Tunnel, GitHub App, OpenScaler VM, 20 MiB upload) remains unverified.
- Repo is committed locally only; no git remote/push.

## Milestone 2 — Database schema & migrations (2026-12-04)

Status: implemented, tested against real PostgreSQL, committed locally. No auth, API routes, dashboards, CSV import or submission logic added.

### Files created / changed
- `prisma/schema.prisma` — complete schema: 14 models, 7 enums, FKs, uniques and indexes.
- `prisma/migrations/20261204163608_init/migration.sql` — initial migration plus hand-written CHECK constraints, HMAC digest format check and the partial unique index.
- `prisma/migrations/migration_lock.toml` — Prisma Migrate lockfile.
- `prisma.config.ts` — explicit `migrations.path`.
- `src/lib/schema.test.ts` — 20 real-PostgreSQL integration tests.
- `src/test/test-db.ts` / `src/test/global-setup.ts` — dedicated `kodikos_test` database creation and `prisma migrate deploy` before Vitest.
- `vitest.config.ts` — routes tests to `kodikos_test`, never the development database.
- `package.json` / `package-lock.json` — added `pg` + `@types/pg` as dev dependencies for test setup.

### Schema summary
- Teams: unique `code_digest` (lowercase hex HMAC-SHA-256, CHECK format), no plaintext code column; `name_key` indexed for duplicate detection.
- Participants: `registration_id` unique; raw check-in columns `checkin_status_raw`, `checkin_at_raw`, `checkin_method_raw` only (D-18/D-34).
- Staff: email unique, Argon2id `password_hash`, role enum (admin/business/marketing/technical), `(id, role)` unique.
- Sessions: subject enum (team/staff), token hash unique, CHECK exactly one subject, expiry index.
- Submission period and ranking publication: singleton rows (`id = 1`), disabled by default, Africa/Algiers, window/publication CHECKs.
- Submissions: one row per team (`team_id` unique) holding the two URLs.
- Deliverable files: three kinds (marketing/business/evidence), `size_bytes` BIGINT, SHA-256, active/replaced status; CHECK size 1..20,971,520; partial unique index one active row per `(team_id, kind)`; version-history index.
- Scores: unique `(team_id, criterion)`; per-criterion CHECK maxima 50/5/20/25; composite FK `(evaluator_id, evaluator_role) -> staff_users(id, role)` plus CHECK so mentors score only their criteria (admin override allowed).
- GitHub: `github_checks` status history; `github_deliveries.delivery_id` is the PK for webhook idempotency.
- Audit: `import_runs` (admin FK, file SHA-256, counts JSON) and `audit_log` (polymorphic actor, JSON meta, no secrets).
- `rules_versions` intentionally **omitted**: P-07 is still PROPOSED (DATABASE.md marks it not final).

### Commands run and results
| Command | Result |
|---|---|
| `npx prisma format` | formatted schema |
| `npx prisma validate` | PASS — schema valid |
| `npx prisma migrate dev --name init --create-only` | migration created |
| `npx prisma migrate dev` | applied `20261204163608_init` to `kodikos_dev` |
| `npx prisma migrate status` | `Database schema is up to date!` |
| `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` | empty migration (no drift) |
| `npx prisma generate` | PASS — Prisma Client 7.10.1 |
| `npm run typecheck` (`tsc --noEmit`) | PASS |
| `npm run lint` | PASS |
| `npm test` (`vitest run`) | 3 files / 22 tests passed (20 new schema tests + Milestone 1 tests) |
| `npm run build` | PASS — `/` static, `/api/health` dynamic |

### Database tests (real PostgreSQL)
- Dedicated `kodikos_test` database is created automatically and receives `prisma migrate deploy`; tests never touch `kodikos_dev`.
- Verified: duplicate HMAC digests rejected; plaintext-looking digest rejected; participant FK; one submission per team; one active file per `(team, kind)` with replaced-row history; independent kinds; exact 20,971,520 B accepted and 20,971,521 B rejected; zero-byte rejected; mentor/criterion role enforcement; composite-FK role pinning; per-criterion maxima and total 100; one score per `(team, criterion)`; session subject consistency; disabled singleton submission period; ranking publication requires a timestamp; import/audit rows; GitHub delivery deduplication; GitHub check status.

### Outstanding issues / deferred
- `kodikos_test` is disposable by design (`beforeEach` truncates it). No real participant data is used.
- Schema/constraints are in place; no application code reads or writes the new models yet (later milestones).
- CSV import, auth, uploads, GitHub API calls and scoring remain unimplemented.
- Real-infrastructure verification (Tunnel, GitHub App, OpenScaler, 20 MiB upload) still pending later milestones.

## Preparation status
| Slice | Scope | Status |
|---|---|---|
| 00 | Intake / CSV spec | DONE |
| 01 | OpenCode & skills research | DONE |
| 02 | External skills inventory | DONE |
| 03 | Custom skill generation prompts | DONE (prompts only, no `SKILL.md` yet) |
| 04 | Architecture & functional spec | DONE |
| 05 | Submission rules, GitHub, security, testing | DONE in working tree (`agent-instructions/`) |
| 06 | Deployment + OpenCode config + permanent decisions | DONE in working tree |
| 07 | Foundation / participant implementation prompts | NOT STARTED |
| 08 | Mentor / admin / deployment implementation prompts | NOT STARTED |
| 09 | Usage guide + final verification | NOT STARTED |

## Deliverables created in this pass
- `agent-instructions/SUBMISSION_RULES.md`
- `agent-instructions/GITHUB_VERIFICATION.md`
- `agent-instructions/SECURITY.md`
- `agent-instructions/TESTING.md`
- `agent-instructions/DEPLOYMENT.md`
- Root `AGENTS.md`, `opencode.jsonc`, `PROGRESS.md`, `IMPLEMENTATION_PLAN.md`
- Corrections applied to `DECISIONS.md`, `PROJECT_SPEC.md`, `CSV_IMPORT_SPEC.md`, `KODIKOS_PROJECT_AUDIT.md`, `KODIKOS_NEXT_STEPS.md`, `SOURCES.md`.

## Resolved decisions recorded
- O-06 RESOLVED (D-38): team codes are case-sensitive and hyphen-sensitive; normalise only trim + remove U+200E/U+200F; no case/hyphen/internal-whitespace/NFC changes.
- F-04 RESOLVED from official docs: activities endpoint and push webhook both require Contents:read (+ mandatory Metadata:read).
- F-07 RESOLVED from official docs: Route Handlers have no built-in body limit; do not use `proxy.ts` (10 MB default truncation); Server Action limits do not apply.

## Application milestones
| # | Milestone | Status |
|---|---|---|
| 1 | Foundation & dependencies | DONE — ACCEPTED |
| 2 | Database & migrations | DONE — ACCEPTED (test DB cleanup guard verified in Milestone 3) |
| 3 | Auth & permissions | DONE LOCALLY — AWAITING REVIEW |
| 4 | Design system | NOT STARTED |
| 5 | CSV import & team management | NOT STARTED |
| 6 | Participant portal | NOT STARTED |
| 7 | Submissions & PDFs | NOT STARTED |
| 8 | GitHub verification | NOT STARTED |
| 9 | Mentor dashboards | NOT STARTED |
| 10 | Scoring | NOT STARTED |
| 11 | Admin | NOT STARTED |
| 12 | Rankings | NOT STARTED |
| 13 | Security & automated testing | NOT STARTED |
| 14 | Docker production simulation | NOT STARTED |
| 15 | OpenScaler deployment | NOT STARTED |
| 16 | Existing Cloudflare Tunnel | NOT STARTED |
| 17 | Backup / restore / rollback | NOT STARTED |

## Explicitly unverified (do not mark as done)
- Real 20 MiB upload through the Cloudflare Tunnel hostname.
- Real GitHub App installation + webhook delivery; exact refs that update `pushed_at`.
- Next.js 16.5 + Prisma 7.10.1 mutual compatibility — **verified** in Milestone 1 (co-install, `prisma generate`, `next build`).
- Exact OpenScaler VM access/disk; exact Node/PostgreSQL image tags.
- HMAC key backup/rotation execution.
- PDF validator (`qpdf --check`) behaviour against the real test corpus.
- OpenCode manual skill copy/loading on v2.3.0.

## Session resume
Read only: this file, `AGENTS.md`, `DECISIONS.md`, and the spec for the active milestone. Do not reload the full repository.
