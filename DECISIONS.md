# DECISIONS

Status legend: CONFIRMED, RESOLVED (open question closed), PROPOSED (needs organizer approval), OPEN, FLAG (risk/discrepancy to handle in the named slice).

## Confirmed
| ID | Decision |
|---|---|
| D-01 | App: Kodikos Submission Platform. Next.js + TypeScript, single app, no separate backend or microservices |
| D-02 | PostgreSQL + Prisma. PostgreSQL never publicly exposed |
| D-03 | Tailwind CSS + shadcn/ui. Zod validation. React Hook Form |
| D-04 | Server-side authentication; passwords hashed with Argon2id |
| D-05 | Tests: Vitest + Playwright |
| D-06 | Deploy: Docker Compose on the OpenScaler VM, app port 3000, persistent VM storage for files and database |
| D-07 | External access through the EXISTING Cloudflare Tunnel. Change only the service target; keep tunnel, hostname, credentials |
| D-08 | Submissions use a shared team code (no per-participant accounts). Individual participant data is kept |
| D-09 | Editing allowed until the closing deadline, then locked automatically (server time) |
| D-10 | Rankings are public to participants, mentors, admin. Publication is controlled by the admin. Ties supported |
| D-11 | Initial accounts: Admin, Business, Marketing, Technical mentors |
| D-12 | Themes: dark + light, default follows OS, shared CSS tokens. Timezone Africa/Algiers |
| D-13 | Brand colours fixed: #35174C, #9741DA, #F5ECFB, #FFFFFF (neutrals may be added for accessibility) |
| D-14 | Scoring: Business 50 + 5 validation, Marketing 20, Technical 25. Max 100. Enforced server-side |
| D-15 | **SUPERSEDED by D-31/D-33 (Update B).** Original: GitHub URL, design system/UI-UX URL, marketing file, business file with configurable types/limits. Final deliverables: 2 URLs + 3 PDFs, see D-31 |
| D-16 | GitHub statuses: Pending, Verified, Post-deadline changes detected, Inconclusive, Verification failed. API failure never penalises a team |
| D-17 | Team codes: never stored in plaintext, never exposed by public APIs |
| D-18 | CSV check-in columns do NOT decide eligibility |
| D-19 | Process: one slice per response, cumulative ZIP is the source of truth, no personal data in the ZIP |
| D-20 | Skills for OpenCode: one folder per skill, directory name = lowercase kebab-case `name`, `description` always written, supporting files in `scripts/` and `references/`. Valid on V1 and V2; V2 is the target (D-28) |
| D-21 | Project skills go in `.opencode/skills/<id>/SKILL.md`; third-party skills are inspected before copying (never run unreviewed scripts) |
| D-22 | `AGENTS.md` stays short; detailed specs are read on demand and NOT added to the config `instructions` array (it loads them every session) |
| D-23 | Cache `warming` stays off. No invented config keys: only keys listed in `01_SKILLS_INVENTORY.md` A8 or present in the official schema |
| D-24 | Project config must restrict risky defaults (V2 allows everything by default): `shell` ask, deny `git push *`/`sudo *`, `external_directory` ask |
| D-25 | **Team-code lookup (resolves O-01; normalisation finalised by O-06/D-38).** Deterministic HMAC-SHA-256 of the normalised code with secret `TEAM_CODE_HMAC_KEY` (environment secret, never in the repo, database, logs or backups of the database). Store only the digest, in a column with a UNIQUE constraint; lookup = compute digest, query by digest. Normalisation is EXACTLY: trim leading and trailing whitespace, remove the invisible direction marks U+200E and U+200F, then stop. Preserve capitalisation and hyphens; never collapse internal whitespace, never apply Unicode NFC/NFKC, never change or remove any other character. Required: rate limiting, generic error messages (no hint whether a code exists), administrator code reset (new code shown once, digest replaced, audit logged). Argon2id (D-04) stays for staff passwords only |
| D-26 | **GitHub integration (resolves O-04).** GitHub App with repository permission "Contents" read-only, subscribed to push webhooks, plus `GET /repos/{owner}/{repo}/activity` to reconcile. The repository owner installs the App on each submitted repository; private repositories work through authorized installations. Webhooks: verify `X-Hub-Signature-256`, store `X-GitHub-Delivery` IDs, process idempotently, reconcile delayed or missing deliveries with the activity API. Verification unavailable or unreliable -> status Inconclusive, never an automatic penalty (D-16) |
| D-27 | **CORRECTION (must be applied in `GITHUB_VERIFICATION.md` and `SUBMISSION_RULES.md`).** Commits made between initial submission and the closing deadline are ALLOWED. A changed SHA between submission and deadline is never a violation. The initial SHA snapshot is informational only. At closing the platform captures the final repository state; a violation is only repository activity timestamped after the closing time. Server-provided times are compared with the closing timestamp (see F-02) |
| D-28 | **OpenCode (resolves O-07).** Installed version is `opencode v2.3.0` (reported by the owner). Use native V2 configuration and permissions syntax in `opencode.jsonc`, a root `AGENTS.md`, and skills in `.opencode/skills/<skill-id>/SKILL.md`. Do not generate V1 configuration. V1 columns in `01_SKILLS_INVENTORY.md` are reference only |
| D-29 | **Brand (O-05, non-blocking).** Build a replaceable brand component with a temporary coding-inspired mark and the Kodikos wordmark. Reserve `public/brand/kodikos-logo-on-light.svg`, `public/brand/kodikos-logo-on-dark.svg`, `public/brand/kodikos-mark.svg`. Do not invent the final official logo. Official assets still required from the organizers |
| D-30 | Do not invent the event deadline or the final official rules. Documents and prompts use configurable settings and placeholders |
| D-31 | **Final deliverables and submission period (resolves O-03; supersedes P-01..P-06 and D-15). Upload limit corrected in Update C.** Every team submits exactly 5 items: (1) GitHub repository URL, (2) Design system + UI/UX URL, (3) Marketing strategy PDF, (4) Business document PDF, (5) Problem-validation evidence PDF. Total = 2 links + 3 PDF uploads. PDF only, no other file type. Limit **20 MiB = 20,971,520 bytes per file**, applied independently to each of the three PDFs; no aggregate limit. Accept size <= 20,971,520 bytes, reject size > 20,971,520. Sizes stored and validated in bytes; UI displays `20 MiB`; binary MiB is never replaced by decimal MB. Timezone Africa/Algiers. Opening and closing dates are admin-configurable (no default dates). **Submissions stay disabled until the administrator configures AND activates the submission period** |
| D-32 | **Standard authenticated PDF upload (Update C; REPLACES the Update B chunked/resumable design, which is withdrawn).** Each PDF is uploaded in a single authenticated request; no chunking, no resumable sessions, no 200 MiB or 50 MiB parameters. 20 MiB (20,971,520 B) is below Cloudflare's documented incoming request-body limit of 100 MB on Free/Pro (also 200 MB Business, up to 5 GB Enterprise; S16, re-read 2026-12-04), so the existing Cloudflare Tunnel needs no special handling beyond keeping the zone's Maximum Upload Size >= 20,971,520 B plus form overhead. Do not rely on raising a Next.js body limit to bypass Cloudflare; here it is simply unnecessary. Requirements in "Upload requirements" below |
| D-33 | **Problem-validation evidence (resolves O-08; replaces P-04).** A separate third PDF is REQUIRED (it is a mandatory deliverable, not optional). Purpose: show the problem the team solves actually exists. May contain research papers, laws/regulations, statistics/reports, surveys, system logs, screenshots, other credible material. Videos: teams include video URLs as clickable links inside the evidence PDF with a short description of what each video demonstrates. Raw video upload is NOT required and NOT supported. It stays separate from the business document. The Business mentor must access BOTH the Business Document and the Problem-Validation Evidence PDF |

## Upload requirements (binding for Slices 04-08; from D-31..D-33)
- Endpoint: authenticated team upload, one PDF per request, deliverable kind (marketing | business | evidence). Team ownership is derived from the session, never from client-supplied team ids. Another team's files and records are never readable or writable (generic not-found/forbidden response).
- Size: enforce 20,971,520 B while streaming the body (abort as soon as the running count exceeds the limit; do not trust `Content-Length` alone) and re-check the stored size. Reject 0-byte files. Use bounded/streamed handling and write to a temp file; no unbounded buffering.
- Validation: PDF signature (`%PDF-` header) and structural/content check (library choice in Slice 05); MIME/extension are never trusted alone. Reject non-PDF content renamed `.pdf` and truncated PDFs.
- Publication: write to a non-public temp path, validate, then atomically move to permanent storage and create/replace the DB record. A failed or interrupted upload leaves the previous valid file untouched and nothing partial is visible to mentors or other teams.
- Cleanup: orphaned temp files from failed or interrupted requests are removed (immediately on failure, plus a scheduled sweep; interval configurable, value proposed in Slice 05).
- Period: upload is accepted only while the admin-activated submission period is open (server time, Africa/Algiers display); rejected before activation and after closing (D-09).
- Files are served only through authenticated, authorized routes (never public static files). Display limit as `20 MiB`; show clear errors for oversize and invalid PDF.

## Document requirements (Slices 04-06; applied in the prepared working tree)
| Document (slice) | Must include |
|---|---|
| PROJECT_SPEC.md (04) | 5 deliverables (2 URLs + 3 PDFs), D-31 limits, D-33 evidence purpose and video-links rule, admin-configured submission period (inactive by default) |
| ARCHITECTURE.md (04) | Standard streamed single-request upload flow, non-public temp and final storage, atomic move, orphan cleanup, Cloudflare note (D-32) |
| DATABASE.md (04) | Three PDF deliverable kinds; sizes as bigint bytes; stored SHA-256 and original filename; submission period settings (opens_at, closes_at, activated flag, timezone); file record only after validation |
| PERMISSIONS.md (04) | Business mentor: Business Document + Evidence PDF; team: own uploads only; no cross-team session access; staff matrix for Marketing/Technical mentors to be defined without contradicting D-33 |
| SUBMISSION_RULES.md (05) | D-31, D-33, D-27, D-30, F-05; rules versioning (P-07, still PROPOSED) |
| GITHUB_VERIFICATION.md (05) | Only the D-27 corrections already listed; no upload changes |
| SECURITY.md (05) | Upload hardening, authorization, PDF validation, temp-file isolation, rate limits on upload endpoints |
| TESTING.md (05) | Upload test matrix below |
| DEPLOYMENT.md (06) | Cloudflare check: zone Maximum Upload Size >= 20,971,520 B plus overhead; tunnel service target unchanged; storage capacity (16 teams x 3 PDFs x 20 MiB worst case, plus temp); temp dir on same volume as final storage |
| 03_OPENCODE_IMPLEMENTATION_PROMPTS.md (07-08) | Evidence PDF in every relevant prompt; standard authenticated PDF upload prompt (20 MiB, validation, atomic publish, cleanup); Business-mentor access to both business PDFs; tests below |

## Upload test matrix (required in TESTING.md and prompts)
Unit/integration: size boundary 20,971,520 B accepted and 20,971,521 B rejected, independently for each of the 3 kinds; 0-byte rejected; oversize body aborted while streaming (also when `Content-Length` is missing or false); non-PDF content renamed `.pdf` rejected; truncated PDF rejected; failed or interrupted upload leaves no visible file and keeps the previous valid file; orphan temp cleanup; memory stays bounded; submissions disabled before activation and after closing; team A cannot read, overwrite or delete team B's files; Business mentor reads Business PDF and Evidence PDF; unauthenticated rejected. E2E (Playwright): upload each of the 3 PDFs, `20 MiB` label shown, oversize error shown. Manual (deployment milestone 16): one 20 MiB PDF through the real Cloudflare Tunnel hostname to confirm no 413.

## Former O-03 proposals (history; resolved in Update B)
| ID | Status |
|---|---|
| P-01 | FINAL -> D-31 (PDF only) |
| P-02 | FINAL -> D-31 (20 MiB = 20,971,520 B; Update C restored the original value, chunking withdrawn) |
| P-03 | FINAL (Africa/Algiers, D-12/D-31) |
| P-04 | REPLACED by D-33: evidence is a required third PDF, not optional |
| P-05 | FINAL -> D-31 (admin-configurable dates, none invented) |
| P-06 | FINAL -> D-31 (disabled until admin configures and activates the period) |
| P-07 | Still PROPOSED, non-blocking: rules versioned and acknowledgements record the rules version. Not part of the final O-03 table; confirm with organizers or decide in Slice 05 |

## Statuses of the earlier open questions
| ID | Status | Where |
|---|---|---|
| O-01 | RESOLVED | D-25 |
| O-02 | RESOLVED (D-34) | Slice 04 |
| O-03 | RESOLVED (Update B) | D-31, D-32 |
| O-04 | RESOLVED | D-26, D-27 |
| O-05 | NON-BLOCKING: needs official logo assets | D-29 |
| O-06 | RESOLVED (finalised 2026-12-04) | D-25, D-38 |
| O-08 | RESOLVED (Update B) | D-33 |
| O-07 | RESOLVED | D-28 |

## Open
| ID | Question | Slice |
|---|---|---|
| - | No blocking open question remains. Non-blocking items: O-05 official logo (D-29); P-07 rules versioning (PROPOSED, non-blocking). Technical verification items are tracked as F-xx flags below | 05-06 |

## Flags (risks and discrepancies, handled in the named slice)
| ID | Flag | Slice |
|---|---|---|
| F-01 | **RESOLVED BY D-31/D-32 (Update C).** Cloudflare proxy request-body limits: 100 MB Free/Pro, 200 MB Business, Enterprise up to 5 GB, adjustable via the zone's Maximum Upload Size (S16, re-read 2026-12-04; the earlier "500 MB Enterprise default" note is superseded). A 20 MiB (20,971,520 B) PDF fits all plans. Still verify in deployment milestone 16 with a real upload through the tunnel hostname and check the zone's Maximum Upload Size | 16 |
| F-02 | `pushed_at` is a field of the repository object and of API samples; activity-feed items carry `timestamp`, not `pushed_at` (S11). Which refs update `pushed_at` is not verified. Use both server-provided times, never one alone; disagreement or missing data = Inconclusive | 05 |
| F-03 | `TEAM_CODE_HMAC_KEY` loss or rotation invalidates every stored digest and plaintext codes are not kept: the key needs secret storage and backup, and a rotation means resetting every team code | 05, 06 |
| F-04 | **RESOLVED (official docs, 2026-12-04; S35-S38).** The repository activities endpoint (`GET /repos/{owner}/{repo}/activity`) requires the fine-grained "Contents" read permission; its response includes the `X-Accepted-GitHub-Permissions` header. A GitHub App subscribing to `push` webhooks also needs "Contents" read; "Metadata" read is mandatory for all Apps. Request only Contents:read + Metadata:read. Permission changes require each installing account to approve again; finalise the permission set before any team installs (S12) | 05 |
| F-05 | Only the repository owner can install the App, so teams must do it before the closing time. Not installed = Inconclusive, no penalty. Rules text must say this | 05 |
| F-06 | Only U+200E/U+200F and BOM are stripped on import. Other invisible characters are reported as warnings, not silently removed | 04 |
| F-07 | **RESOLVED (official docs, 2026-12-04; S39-S41).** Next.js Route Handlers have no documented built-in request-body size limit. `experimental.proxyClientMaxBodySize` (default 10 MB) applies only when a `proxy.ts` is used and silently truncates the body, so do NOT route uploads through `proxy.ts`/middleware. Server Actions `bodySizeLimit` does not apply to Route Handlers. Uploads use a Route Handler on the Node runtime with streaming; still confirm with a 20 MiB boundary test in the upload milestone | 05 |
| F-08 | **RESOLVED BY D-35 (Slice 04).** D-14 gives Business 50 + 5 validation points. It is not stated whether the 5 validation points are scored from the Evidence PDF. Do not assume; ask organizers or leave the rubric mapping to Slice 04 as an open point | 04 |
| F-09 | Disk capacity: worst case 16 teams x 3 PDFs x 20 MiB plus temp files. Sized as PROPOSED T-06 (40 GiB min / 60 GiB recommended); verify the actual volume in deployment milestone 15 | 15 |
| F-10 | **RESOLVED BY D-36 (Prisma 7, pin ^7.10.1).** Prisma version was not decided. The inspected Prisma skills default new apps to Prisma ORM 8 (S17). Pin the Prisma major in `AGENTS.md` once the owner or Slice 04 decides | 04 |
| F-11 | **RESOLVED BY D-36 (Next.js ^16.5).** Next.js version was not decided. Bundled-docs `AGENTS.md` generation is reported for Next.js 16.3+ (S19, from search extracts); `next-dev-loop` needs a running dev server plus the external `agent-browser` CLI. Decide the version in Slice 04 and verify from official docs | 04 |
| F-12 | Trail of Bits skills are CC BY-SA 4.0 (ShareAlike). Do not copy them into the repo without a licence decision; Optional only | 03, 06 |
| F-13 | Skill install via `npx skills add` and loading by ID on OpenCode v2.3.0 are unverified; verify the manual copy procedure (A5) in Slice 06 | 06 |

## Corrections applied in the prepared working tree (Slice 05)
- `GITHUB_VERIFICATION.md`: apply D-26 and D-27. Remove any rule that treats a changed SHA between submission and deadline as a violation. Add: delivery-ID storage, signature check, idempotency, reconciliation, Inconclusive on unavailable verification, App installation requirement (F-05), time-source comparison (F-02).
- `SUBMISSION_RULES.md`: apply D-27 (edits to the repository are allowed until closing), P-01 to P-07 as "proposed", D-30, F-01 and F-05.
- `SUBMISSION_RULES.md` and all documents: apply D-31..D-33 (Update C). The only PDF limit is 20 MiB = 20,971,520 B; no 200 MiB, 50 MiB or chunked/resumable upload anywhere.
- Preserved unchanged: D-25/D-38 (O-01, O-06), D-26/D-27 (O-04), D-28 (O-07), D-29 (O-05). O-06 is RESOLVED (O-02 resolved by D-34 in Slice 04).

## Slice 04 decisions (applied 2026-12-04)
| ID | Decision |
|---|---|
| D-34 | **O-02 resolved.** CSV check-in fields (`Checked In`, `Checked In At`, `Check-in Method`) are stored as informational metadata only (raw text columns on participants). Never used for eligibility, access, scoring or ordering (D-18 unchanged). Ambiguous dates (e.g. `12/3/2026`) are preserved raw; no parsed date is stored or guessed |
| D-35 | **F-08 resolved.** The Business mentor evaluates the Problem-Validation Evidence PDF for the additional 5 points (criterion `validation`, 0-5). Uploading the PDF alone awards no points; only the mentor's score record does. Business mentor scores Business 0-50 + validation 0-5. Total stays 100 (50+5+20+25) |
| D-36 | **Versions (F-10, F-11).** Verified from official sources 2026-12-04 (S30-S33). Next.js 16.5.0 exists (official blog, published 2026-12-02); a 16.5.x security patch release is announced for 2026-12-15, so use `^16.5` with lockfile and take the latest 16.5.x, not a frozen 16.5.0. Prisma 7.10.1 is the latest stable on the GitHub releases page (19 Oct); Prisma 8 is still a release candidate and its CLI does not read `schema.prisma` -> pin Prisma **`^7.10.1`** for both `prisma` and `@prisma/client`, keeping them on the same range; override Prisma skills that default to 8. Prisma 7 requires Node >= 20.19.0 (recommended 22.x, S47) and uses ESM, the `prisma-client` generator with a required `output`, and the `@prisma/adapter-pg` driver adapter with `prisma.config.ts` (S47, S48). Next.js requires Node >= 20.9 (S33/S49). Pin the exact Node LTS in Docker in the deployment milestone. **Next.js 16.5 + Prisma 7.10.1 mutual compatibility: no documented conflict found, but no official compatibility matrix exists, so it is NOT recorded as fully confirmed:** the first implementation prompt must run an install + `prisma generate` + `next build` smoke test and stop on failure |
| D-37 | Staff permission matrix (Marketing/Technical least privilege) as in `agent-instructions/PERMISSIONS.md`; Business mentor reads Business + Evidence PDFs only (D-33) |
| D-38 | **O-06 RESOLVED (final, 2026-12-04).** Team codes are case-sensitive and hyphen-sensitive. Accepted input is the exact code after this normalisation only: (1) trim leading and trailing whitespace; (2) remove U+200E and U+200F; (3) preserve capitalisation and hyphens; (4) do not collapse internal whitespace; (5) do not apply Unicode NFC/NFKC; (6) do not change, remove or fold any other character. A lowercase or hyphenless variant therefore produces a different digest and does not authenticate. No further organizer question is needed and no alternative format is inferred. The observed format `XXXX-XXXX` remains a warning-only pattern, not a validation gate |

## Proposed technical defaults (not organizer-confirmed; implementation may revise with a recorded decision)
These are engineering choices proposed to unblock Slice 05/06. They are NOT authoritative product requirements and must not be quoted as confirmed. Each will be finalised in the named document.

| ID | Proposal | Where |
|---|---|---|
| T-01 | Sessions: opaque 256-bit random token, store SHA-256 hash. Cookie `__Host-kodikos_session`, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`. Team absolute lifetime 24 h / idle 12 h; staff absolute 12 h / idle 2 h | SECURITY.md |
| T-02 | Rate limits: login 10 attempts / 15 min per IP and 5 failed attempts / 15 min per code digest; upload 6 / 10 min and 20 / hour per team, one concurrent upload per team | SECURITY.md |
| T-03 | Argon2id parameters: m=19,456 KiB, t=2, p=1 (OWASP baseline); tune only with a recorded decision | SECURITY.md |
| T-04 | PDF structural validation: `qpdf --check` (qpdf 12.x, Apache-2.0). Reject exit code 2 and any encrypted/password-protected file; require at least one page. Verify against a test corpus in the upload milestone | SECURITY.md, TESTING.md |
| T-05 | Temp-file sweep: remove `uploads/tmp` entries older than 6 h; interval configurable via `TMP_MAX_AGE` | SECURITY.md |
| T-06 | VM disk baseline: 40 GiB minimum, 60 GiB recommended (16 teams x 3 x 20 MiB = 960 MiB live uploads plus temp, database, backups, OS/Docker). Verify the actual provisioned volume in the deployment milestone | DEPLOYMENT.md |
| T-07 | CSRF: SameSite cookie plus strict `Origin`/`Sec-Fetch-Site` check on every mutating request; no token needed for JSON fetch routes if origin check passes | SECURITY.md |
