# TESTING

Required test strategy and acceptance gates. Stack: **Vitest** (unit/integration) + **Playwright** (E2E), per D-05. Tests must be real: no faked assertions, no skipped gates reported as passing. Use synthetic data only; never commit real participant data or real team codes.

## 1. Principles
- Test at the lowest layer that can prove the rule; keep route handlers thin and business logic unit-testable.
- Every security rule in `SECURITY.md`, every upload boundary in `DECISIONS.md`, and every rule in `SUBMISSION_RULES.md` has at least one test.
- Run the touched module's tests while working; run the milestone gate (full Vitest + relevant Playwright) before declaring a milestone done.
- Real-infrastructure checks are separate manual gates and must be recorded; unit tests cannot substitute.

## 2. Setup (milestone 1)
- Vitest with a Postgres test database (containerized), migrations applied to a dedicated test DB.
- Playwright against a built app with a seeded synthetic database.
- Factories/fixtures for teams, staff, periods, files, and GitHub deliveries. Synthetic codes are clearly fake.
- A small PDF corpus: valid PDF, valid 20 MiB PDF, 20 MiB + 1 byte, 0 byte, renamed non-PDF, truncated PDF, encrypted PDF, header-only file.
- CI: install from lockfile, type-check, lint, unit/integration, build, then E2E. A failing gate blocks the milestone.

## 3. Unit and integration matrix

### 3.1 Team codes and auth
- Normalisation (D-38): leading/trailing whitespace and U+200E/U+200F strip -> same digest; lowercase, hyphen-removed, internal-whitespace-collapsed, NFC/NFKC-changed variants -> **different** digest.
- Digest lookup by UNIQUE column; plaintext never stored or logged.
- Wrong code -> generic error; no existence oracle.
- Code reset invalidates old code and old sessions; new code shown once; audit entry.
- Staff Argon2id hashing/verification; password never logged.
- Session expiry (absolute and idle), logout invalidation, cookie flags; cross-role denial; default deny.
- CSRF origin check rejects missing/mismatched origin on mutating requests.
- Rate limits for login (per IP and per digest) return generic responses.

### 3.2 Submission period
- Disabled before configuration and before activation.
- Open at `opens_at`, closed at `closes_at` (boundary instants), server-time authority.
- No edit/upload after closing; staff scoring still allowed after closing.
- Africa/Algiers display vs UTC storage.

### 3.3 CSV import
- Per `CSV_IMPORT_SPEC.md` section 7: valid file; whitespace/direction-mark invariance; lowercase/hyphenless/internal-whitespace variants differ; duplicate digest rejected; missing column; duplicate ID; code shared by two teams; one team two codes; other invisible characters warned not removed; BOM; idempotent re-import; rename; rotation; team missing from later file flagged not deleted.
- Preview is non-destructive; confirm is one transaction + audit entry.
- Check-in columns never affect eligibility/access/scoring.

### 3.4 PDF upload (exact boundaries, per kind)
- `20,971,520` bytes accepted; `20,971,521` rejected — independently for `marketing`, `business`, `evidence`.
- 0-byte rejected.
- Oversize aborted while streaming, including when `Content-Length` is missing or false.
- Non-PDF content renamed `.pdf` rejected; truncated PDF rejected; encrypted PDF rejected; at least one page required.
- `qpdf --check` exit-code handling (2 reject; 3 warnings handled per policy; 0 accept) against the corpus (T-04).
- Failed/interrupted upload leaves no visible file and keeps the previous valid file.
- Atomic publish ordering; old blob deleted only after commit.
- Orphan temp cleanup on failure and scheduled sweep (T-05).
- Memory stays bounded under a large/streaming body.
- Team A cannot read, overwrite, or delete Team B's files; unauthenticated rejected; generic not-found.
- Business mentor can read Business and Evidence PDFs; Marketing mentor cannot read Business/Evidence; Technical mentor cannot read PDFs.
- Download headers correct (`application/pdf`, `nosniff`, `private, no-store`), no `public/` exposure.
- Upload rate limits and one-concurrent-upload rule.

### 3.5 GitHub verification
- Webhook signature: valid accepted, invalid/missing rejected; timing-safe comparison.
- Delivery idempotency; duplicate delivery is a no-op; malformed/oversize body handled.
- Reconciliation covers missed/delayed deliveries.
- Timestamp classification: activity before/after `closes_at`; initial SHA change before closing is **not** a violation.
- Missing App installation, API failure, rate limiting, missing/conflicting timestamps -> Inconclusive, never penalty.
- Permission failure (403) classified as Inconclusive.

### 3.6 Scoring and rankings
- Maxima enforced server-side for each criterion (50/5/20/25); total never exceeds 100.
- Only Business mentor writes validation; cross-mentor writes denied; one score per (team, criterion).
- Uploading evidence awards zero by itself.
- Ranking hidden until publication; visible after; ties share a rank; client cannot submit a total.
- Score changes before publication reflected; publication gate enforced.

### 3.7 Admin
- CSV import, code reset, period activation, staff account lifecycle, publication, audit view — all admin-only and audited.
- No destructive action is silent; no secret in audit meta.

### 3.8 Authorization fuzzing
- Enumerate routes; assert unauthenticated/unauthorized access is denied by default.
- Attempt cross-team id/path manipulation on every file and form route.

## 4. E2E (Playwright)
- Admin configures and activates the period.
- Team logs in with a synthetic code, submits 2 URLs + 3 PDFs, sees `20 MiB` label and per-file status, replaces a file, and sees the read-only view after closing.
- Oversize error shown for `20,971,521` bytes; invalid PDF error shown for a renamed file.
- Mentor logs in, sees only permitted deliverables, submits scores; totals/ranking correct.
- Admin publishes ranking; team sees it only after publication.
- Theme toggle (dark/light/OS) and accessible contrast smoke check.

## 5. Manual / real-infrastructure gates (record results)
| Gate | Where | Pass condition |
|---|---|---|
| 20 MiB PDF through the real Cloudflare Tunnel hostname | Deployment | No 413; file stored and downloadable |
| Zone Maximum Upload Size >= 20,971,520 B + overhead | Deployment | Verified in Cloudflare dashboard |
| GitHub App on a test repo, real webhook delivery | GitHub milestone | Signature accepted; statuses correct; Inconclusive on forced outage |
| Backup/restore DB + uploads + HMAC key | Deployment | Team-code login works after restore; files open |
| Docker restart persistence | Deployment | DB and uploads survive restart; app healthcheck passes |
| Disk headroom / temp sweep | Deployment | Usage within budget (T-06) |

## 6. Milestone acceptance gates
1. **Foundation:** clean install from lockfile, type-check, `prisma generate`, `next build`, DB health; install/build smoke test for Next.js `^16.5` + Prisma `^7.10.1` passes or stops.
2. **DB/migrations:** constraints, enums, partial unique index, size CHECK, migration/rollback; no plaintext codes.
3. **Auth/permissions:** full 3.1 + 3.8 pass.
4. **Design system:** tokens, both themes, accessible contrast, replaceable brand.
5. **CSV:** full 3.3 pass.
6. **Portal:** full 3.2 + E2E submit flow.
7. **Uploads:** full 3.4 + E2E upload + manual Cloudflare gate scheduled.
8. **GitHub:** full 3.5 + integration against a test repo.
9. **Mentors/scoring:** 3.6 + mentor E2E.
10. **Admin/rankings:** 3.7 + publication E2E.
11. **Security/testing:** 3.8, headers, secret scan, full suite.
12. **Docker/deploy/backup:** sections 5 and deployment runbook.

## 7. Reporting
- `PROGRESS.md` records which gate passed, when, and any known gaps.
- Never report a gate as passed if it was skipped, mocked, or only partially run. Unverified real-infrastructure items remain listed as unverified.
