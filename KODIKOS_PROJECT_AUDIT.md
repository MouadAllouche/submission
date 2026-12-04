# Kodikos Project Audit

**Audit date:** 2026-12-04  
**Source archive:** `kodikos-preparation-slice-04.zip`  
**Archive verification:** Valid ZIP; `unzip -tq` reported no compressed-data errors.  
**Audit extraction:** `/tmp/kodikos-audit-slice04`  
**Application implementation:** Not present; no application code was supplied or modified.

## 1. Executive summary

The archive was a preparation package for Slices 00-04: project intake, verified OpenCode/skills research, external skill inventory, custom-skill generation prompts, and four core specification documents. It did not contain the Kodikos application, the Slice 05-09 documents, an implementation repository, generated skills, or deployment configuration.

**Current checkpoint (updated 2026-12-04):** Slices 00-04 complete in the archive; the previously missing Slice 05/06 documents and OpenCode resources have now been prepared in this working tree. Application implementation has **not** started.

**Prepared since the archive (working tree):**

1. `agent-instructions/SUBMISSION_RULES.md`, `GITHUB_VERIFICATION.md`, `SECURITY.md`, `TESTING.md`, `DEPLOYMENT.md`.
2. Root `AGENTS.md`, V2-native `opencode.jsonc`, `PROGRESS.md`, `IMPLEMENTATION_PLAN.md`.
3. Corrections to `DECISIONS.md`, `PROJECT_SPEC.md`, `CSV_IMPORT_SPEC.md`, `SOURCES.md`, and these audit/next-step files.

**Remaining blockers / open technical items (non-blocking for documentation):**

1. O-06 is **RESOLVED** (D-38): team codes are case-sensitive and hyphen-sensitive; normalise only by trimming surrounding whitespace and removing U+200E/U+200F; no case/hyphen/internal-whitespace/NFC change.
2. GitHub permission facts are now verified (F-04): repository activities endpoint and push webhooks require Contents:read (+ mandatory Metadata:read). Still unverified: the exact refs that update `pushed_at`, and real App/webhook behaviour.
3. Next.js upload behaviour is now verified (F-07): Route Handlers have no documented built-in body limit; do not use `proxy.ts` (10 MB default truncation); Server Action limits do not apply. Real 20 MiB Cloudflare test remains.
4. Session lifetimes, rate limits, Argon2id parameters, PDF validator, and disk sizing now have **PROPOSED** defaults (T-01..T-07), not organizer-confirmed.
5. HMAC key backup/rotation execution, OpenScaler VM specifics, exact Node/PostgreSQL image tags, and OpenCode skill loading on v2.3.0 still require real-environment verification.
6. The Next.js 16.5 + Prisma 7.10.1 combination has no official compatibility matrix and needs the Milestone 1 smoke test.

The latest explicit user decisions supersede any archive text that conflicts. The archive's team-code rule ("collapse whitespace") was corrected: the canonical rule is trim leading/trailing whitespace, remove only U+200E/U+200F, preserve case, hyphens, internal whitespace, and all other characters.

## 2. Archive inventory

### 2.1 Extraction verification

- ZIP test: passed.
- Files extracted: 14 archive entries, including 13 regular files and 1 `.gitkeep` placeholder.
- No executable application source, migrations, package manifest, lockfile, or Docker configuration was found.
- The original ZIP was not modified.

### 2.2 Complete file inventory

| Path | Lines | Purpose | Status |
|---|---:|---|---|
| `kodikos-opencode-preparation/README.md` | 17 | Package overview and resume commands | Read complete |
| `kodikos-opencode-preparation/STATE.md` | 74 | Checkpoint status and exact next action | Read complete |
| `kodikos-opencode-preparation/MANIFEST.md` | 24 | File inventory and planned slices | Read complete |
| `kodikos-opencode-preparation/HANDOFF.md` | 14 | New-session resume instructions | Read complete |
| `kodikos-opencode-preparation/DECISIONS.md` | 128 | Decisions D-01-D-37, flags F-01-F-13, open items | Read complete |
| `kodikos-opencode-preparation/SOURCES.md` | 62 | External source and verification inventory | Read complete |
| `kodikos-opencode-preparation/01_SKILLS_INVENTORY.md` | 170 | OpenCode and external skills audit | Read complete |
| `kodikos-opencode-preparation/02_SKILL_GENERATION_PROMPTS.md` | 167 | Nine custom-skill prompts | Read complete |
| `kodikos-opencode-preparation/agent-instructions/CSV_IMPORT_SPEC.md` | 68 | CSV schema, normalization and import behavior | Read complete |
| `kodikos-opencode-preparation/agent-instructions/PROJECT_SPEC.md` | 52 | Product, deliverables, roles, scoring and themes | Read complete |
| `kodikos-opencode-preparation/agent-instructions/ARCHITECTURE.md` | 38 | Components, auth, upload flow and operations | Read complete |
| `kodikos-opencode-preparation/agent-instructions/DATABASE.md` | 30 | Logical schema and constraints | Read complete |
| `kodikos-opencode-preparation/agent-instructions/PERMISSIONS.md` | 33 | Role/resource authorization matrix | Read complete |
| `kodikos-opencode-preparation/custom-skills/.gitkeep` | 0 | Empty custom-skill placeholder | Placeholder only |

No nested support files or skill `SKILL.md` files exist outside the custom-skills placeholder.

## 3. Completed preparation slices

| Slice | Intended purpose | Actual files found | Status | Missing work |
|---|---|---|---|---|
| 00 | Intake and project baseline | `CSV_IMPORT_SPEC.md`, initial checkpoint files | DONE in archive | None for the archived checkpoint |
| 01 | OpenCode and skills research | `01_SKILLS_INVENTORY.md` Part A, `SOURCES.md` S1-S9 | DONE in archive | Installation remains unverified |
| 02 | External skills inventory | `01_SKILLS_INVENTORY.md` Part B, source pins S17-S29 | DONE in archive | No third-party skills are installed |
| 03 | Missing/custom skills | `02_SKILL_GENERATION_PROMPTS.md`, nine prompts | DONE as prompts | Nine skills have no actual `SKILL.md` files |
| 04 | Architecture and functional specification | `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `DATABASE.md`, `PERMISSIONS.md`, D-34-D-37 | DONE in archive | No implementation |
| 05 | Submission rules, GitHub, security, testing | Prepared in working tree | DONE (docs) | `SUBMISSION_RULES.md`, `GITHUB_VERIFICATION.md`, `SECURITY.md`, `TESTING.md` |
| 06 | Deployment and permanent OpenCode instructions | Prepared in working tree | DONE (docs) | `DEPLOYMENT.md`, root `AGENTS.md`, `PROGRESS.md`, V2 config and decisions copy |
| 07 | Foundation and participant implementation prompts | Not present | TODO | `03_OPENCODE_IMPLEMENTATION_PROMPTS.md` foundation/participant prompts |
| 08 | Mentor, admin and deployment implementation prompts | Not present | TODO | Remaining implementation/deployment prompts |
| 09 | Usage guide and final verification | Not present | TODO | `04_HOW_TO_USE_THIS_PACKAGE.md`, final package verification |

The `FINALIZE` step is also absent and should remain a package-verification step, not application implementation.

## 4. Incomplete or missing documents

### Missing at archive time — now prepared in the working tree

- `agent-instructions/SUBMISSION_RULES.md` — prepared
- `agent-instructions/GITHUB_VERIFICATION.md` — prepared
- `agent-instructions/SECURITY.md` — prepared
- `agent-instructions/TESTING.md` — prepared
- Compact root `AGENTS.md` — prepared
- Permanent `DECISIONS.md` — prepared at root
- `agent-instructions/DEPLOYMENT.md` — prepared
- `opencode.jsonc` V2-native configuration — prepared
- `PROGRESS.md` — prepared
- `IMPLEMENTATION_PLAN.md` — prepared (focused plan + Milestone 1 acceptance criteria)

### Still missing (deferred, not required to start coding)

- Implementation prompts, likely as `03_OPENCODE_IMPLEMENTATION_PROMPTS.md`
- Usage guide `04_HOW_TO_USE_THIS_PACKAGE.md`
- Actual custom-skill `SKILL.md` folders (generate per milestone after their input specs exist)
- Application source, schema, migrations, lockfile, Docker configuration

### Missing and potentially unnecessary

- Separate implementation services or backend: the archive chooses a single Next.js application.
- Custom agents beyond `build`, `plan`, and possibly a read-only reviewer: there is no verified need for more.
- Chunks/resumable PDF upload: explicitly withdrawn.
- Raw video upload support: not required.
- Separate rules acknowledgment system: P-07 remains proposed, not confirmed.
- Official logo assets: not available, and a replaceable placeholder is sufficient until supplied.

## 5. Confirmed project requirements

### 5.1 User-confirmed updates, latest precedence

| Requirement | Status | Note |
|---|---|---|
| HMAC-SHA-256 team-code lookup | Confirmed | Trim surrounding whitespace; remove only U+200E/U+200F; preserve case and hyphens |
| Exactly five deliverables | Confirmed | 2 URLs plus 3 PDFs |
| PDF size | Confirmed | 20 MiB / exactly 20,971,520 bytes per PDF |
| PDF upload | Confirmed | Standard authenticated single request; no chunking |
| PDF validation | Confirmed | Actual PDF content and structure must be validated |
| Video evidence | Confirmed | Clickable URLs and short descriptions inside evidence PDF; no raw upload |
| Scoring | Confirmed | Business 50, validation 5, marketing 20, technical 25; total 100 |
| Validation points | Confirmed | Business mentor scores the evidence PDF; upload alone awards zero |
| CSV | Confirmed | Unique code per team, participants retained, check-in informational, no guessed dates |
| GitHub deadline | Confirmed | Pre-closing commits allowed; post-closing activity investigated; inconclusive is not penalty |
| Timezone | Confirmed | Africa/Algiers |
| Period | Confirmed | Admin configures and activates; disabled while not configured/activated |
| Theme | Confirmed | Kodikos purple/plum identity; dark and light themes |
| OpenCode | Confirmed | v2.3.0 |
| Development host | Confirmed | Linux Mint |
| Production host | Confirmed | OpenScaler VM |
| Cloudflare | Confirmed | Existing Tunnel preserved |
| App host port | Confirmed | `127.0.0.1:3000` |

### 5.2 Archive-verified application requirements

- Single Next.js + TypeScript application with PostgreSQL and Prisma.
- Docker Compose with `app` and `db` services; persistent `pgdata` and `uploads` volumes.
- PostgreSQL is never publicly exposed.
- Teams use shared codes and opaque server sessions; staff use Argon2id passwords and role sessions.
- Links: GitHub repository and design/UI-UX URL.
- PDFs: marketing, business and problem-validation evidence.
- Admin can import CSV, reset codes, configure the submission period, publish rankings and view audit logs.
- Staff can evaluate assigned deliverables with server-enforced ranges.
- Public ranking publication is controlled by admin; ties share rank.

## 6. Open decisions and technical flags

| ID | Description | Status | Evidence | Required action |
|---|---|---|---|---|
| O-06 | Lowercase or hyphenless team code acceptance | **RESOLVED (D-38)** | `DECISIONS.md` D-25/D-38 | Case-sensitive and hyphen-sensitive; trim + remove U+200E/U+200F only; no other normalisation |
| F-02 | GitHub activity timestamp coverage and disagreement handling | PARTIALLY verified | `DECISIONS.md` F-02; S34 | `timestamp` field and Contents:read verified; exact refs that update `pushed_at` still unverified; disagreement -> Inconclusive |
| F-03 | HMAC key backup and rotation | CONFIRMED requirement; implementation/operations open | D-25, F-03; DEPLOYMENT §9 | Define secret manager/VM backup and a reset-all-codes procedure; test restore |
| F-04 | GitHub App exact permissions and installing-account approval | **RESOLVED (S34-S38)** | D-26, F-04, S34-S38 | Contents:read + Metadata:read; finalise before teams install; permission changes need re-approval |
| F-05 | Participant GitHub App installation instructions | DOCUMENTED (GITHUB_VERIFICATION §3) | D-26, F-05 | Instructions and Inconclusive behaviour written; real installation test remains |
| F-07 | Next.js upload body behavior | **RESOLVED (S39-S41)** | F-07, D-32 | Route Handlers have no built-in limit; avoid `proxy.ts` (10 MB default); test 20 MiB boundary in Milestone 7 |
| PDF library | Structural PDF validation choice | **PROPOSED (T-04)** | D-32; S42 | `qpdf --check`; reject exit 2 and encrypted files; require >=1 page; verify test corpus |
| F-09 | Disk capacity | **PROPOSED (T-06)** | F-09; DEPLOYMENT §4 | 40 GiB min / 60 GiB recommended including temp/DB/backups; verify actual VM |
| F-10 | Prisma major | VERIFIED as pin `^7.10.1` for both packages | D-36/S32 | Pin and verify `prisma generate` at implementation smoke test |
| F-11 | Next.js major | VERIFIED decision `^16.5` | D-36/S30-S33 | Lockfile latest patch and rerun official Node/docs verification |
| F-12 | Trail of Bits skill license | OPTIONAL concern | D-20, F-12 | Do not copy ShareAlike skills; choose non-restrictive or license-neutral set |
| F-13 | Skill installer and V2 loading | UNVERIFIED | F-13 | Test manual copy and loading in actual v2.3.0 before generating skills |
| Node.js | LTS Docker runtime | UNVERIFIED exact runtime | D-36/S33 | Recheck Next.js 16.5 minimum and use an official maintained Node LTS image; record exact tag |
| Prisma/Next.js compatibility | Mutual compatibility | NOT FORMALLY VERIFIED | D-36 | Run install, `prisma generate`, migration, and `next build` smoke test (Milestone 1) |
| Session/lifetime | Cookie duration and storage policy | **PROPOSED (T-01)** | D-25/ARCHITECTURE; SECURITY §2 | Opaque token, hashed storage, `__Host-` cookie; team 24h/12h, staff 12h/2h |
| Rate limits | Login/upload thresholds | **PROPOSED (T-02)** | D-25/SECURITY §2 | Login 10/15min per IP, 5/15min per digest; upload 6/10min, 20/hour per team |
| Cloudflare limit | Real zone Maximum Upload Size | NOT LIVE-TESTED | D-32/F-01 | Manual 20 MiB upload through real hostname in deployment gate |
| P-07 | Rules version and acknowledgments | PROPOSED | DECISIONS P-07 | Organizer approval or explicit skip in final rules |
| O-05 | Official Kodikos logo | UNAVAILABLE; placeholder acceptable | D-29 | Organizer supplies assets; keep replaceable component |
| O-02/D-34 | Check-in date interpretation | RESOLVED: raw metadata only | D-34 | Preserve raw text, no parsing |

### Classification

- **Confirmed user decisions:** list in Section 5.1.
- **Verified technical facts:** archive source pages and pinned skill repositories; D-36 versions; HMAC and upload rules.
- **Proposed defaults:** T-01..T-07 (sessions, rate limits, Argon2id params, PDF validator, temp sweep, disk sizing, CSRF) and P-07.
- **Organizer questions:** logo assets (O-05), any later rubric detail, event dates and final rules (D-30). O-06 is resolved.
- **Real-infrastructure tests:** Cloudflare upload, HMAC backup/restore, Docker production, GitHub App installation and webhooks, disk capacity, session behavior and browser automation.

## 7. Skills status

### Existing external skills

The archive recommends:

- Essential: `prisma-orm-setup`, `prisma-client-api`, `shadcn`, `docker-compose-patterns`, `docker-build-strategies`.
- Useful by milestone: `supabase-postgres-best-practices`, `prisma-cli`, `vitest`, `playwright-cli`, `github-webhooks`, `docker-destructive-guardrails`, `vercel-react-best-practices`.
- Useful as version-matched framework documentation rather than an installed Next.js skill: Next.js bundled docs/`AGENTS.md`.

Optional: Next.js dev loop, composition patterns, web-design guidelines, Docker project foundations, frontend design, security review and Cloudflare read-only references.

Rejected or skipped: PDF skill, generic webapp-testing skill, Workers/Wrangler skills, Tailwind repos with unknown provenance, Prisma managed/MongoDB skills, unrelated Docker skills and Trail of Bits skills without a license decision.

### Custom skills

Nine copy-ready generation prompts exist. No custom skill currently exists as an installed `.opencode/skills/<id>/SKILL.md` folder:

1. `kodikos-submission-rules`
2. `kodikos-scoring`
3. `kodikos-auth-team-codes`
4. `kodikos-pdf-upload`
5. `kodikos-github-verification`
6. `kodikos-theme-brand`
7. `kodikos-csv-import`
8. `kodikos-deployment-checklist`
9. `kodikos-test-plan`

No skill installation was executed or tested. The smallest practical set is:

- Generate custom domain skills as they become relevant, not all nine immediately.
- Install only Essential external skills first, plus a milestone-matched useful skill.
- Do not install the optional PDF, web-design, Trail of Bits or Cloudflare runtime skills in the default context.
- Validate manual copying and skill discovery in OpenCode v2.3.0 before relying on generated skills.

## 8. Technical architecture assessment

### Stack suitability

| Technology | Assessment |
|---|---|
| Next.js App Router | Suitable for the single-app monolith. Use route handlers for standard uploads and server-side authorization. |
| TypeScript | Suitable; strict configuration should be baseline. |
| PostgreSQL | Suitable; keep internal to Docker and the database outside public routing. |
| Prisma 7 | Suitable but newly selected. Pin `^7.10.1` for `prisma`/`@prisma/client`, not Prisma 8 RC. Prisma 7 needs Node >= 20.19.0, ESM, `prisma.config.ts`, and `@prisma/adapter-pg`. Smoke-test migrations and adapter setup. |
| Tailwind CSS | Suitable, but the archive does not decide major version. Use an existing Next.js-compatible setup and shared CSS tokens. |
| shadcn/ui | Suitable. Generated registry/MCP features should remain disabled until reviewed. |
| Zod | Suitable for route, form and server validation. |
| React Hook Form | Suitable for forms, but file and period decisions remain server-side. |
| Argon2id | Suitable for staff passwords only; not for team codes. |
| Docker Compose | Suitable for app + PostgreSQL and persistent volumes. |
| Vitest | Suitable for domain and integration tests. |
| Playwright | Suitable for browser and E2E tests. |

### Compatibility and dependency risks

- Next.js 16.5 and Prisma 7.10.1 were selected from the archive's 2026-12-04 research, but mutual compatibility was not proven.
- Prisma 7 setup may require `@prisma/adapter-pg` and `prisma.config.ts`; exact setup must come from the installed official package/docs, not assumptions.
- `^16.5` and `^7.10.1` are intentionally range-based, so lock both with a lockfile and repeat smoke tests after upgrades.
- Node exact LTS remains to be selected and verified against Next.js 16.5.
- No PDF structural-validation library is selected; PDF validation must work independently of MIME and filename.
- No session library, cookie lifetime or rate-limit library is selected.
- Next.js 20 MiB route behavior, proxy behavior and Cloudflare Tunnel behavior are all real verification items.

## 9. Remaining preparation roadmap

### Before coding

1. ~~Produce the four critical Slice 05 specs~~ — DONE (working tree).
2. ~~Resolve O-06~~ — DONE (D-38): case-sensitive and hyphen-sensitive.
3. ~~Verify GitHub App permissions, activity API semantics and webhook details~~ — DONE for permissions/timestamps (S34-S38); real App/webhook test remains in Milestone 8.
4. ~~Select a PDF structural-validation library~~ — PROPOSED T-04 (`qpdf --check`); verify test corpus in Milestone 7.
5. ~~Verify Next.js route-handler body handling~~ — DONE (S39-S41); 20 MiB boundary test remains in Milestone 7.
6. ~~Define session lifetime, CSRF policy and rate limits~~ — PROPOSED T-01/T-02/T-07; finalise at Milestone 3.
7. Rules acknowledgment P-07 remains PROPOSED/non-blocking; decide before Milestone 6 if it affects the submit UI.

### Generated by OpenCode when implementation starts

- External Essential skill folders should be copied and reviewed in the application repository.
- Custom domain skill folders should be generated only after their input specs exist.
- `AGENTS.md`, `opencode.jsonc`, `PROGRESS.md` are now prepared; implementation prompts should be generated only at the relevant milestone after Milestone 1 is approved.

### Generate only with relevant implementation milestone

- CSV and auth skills: foundation/auth milestone.
- PDF and submission skills: submission milestone.
- GitHub skill: GitHub milestone.
- Scoring and role skills: mentor milestone.
- Deployment skill: Docker/production milestone.
- Test skill: whenever test infrastructure is installed, and refine per gate.

### Skip unless needed

- PDF content authoring/editing skill.
- Generic webapp-testing skill where Playwright CLI is sufficient.
- Cloudflare Workers skills.
- Multiple custom agents.
- Any Trail of Bits skill until license and use are approved.
- Raw video processing and resumable upload infrastructure.

## 10. Actual application development roadmap

### Stage 1: Requirements recovery and repository initialization

- **Objective:** create one application repository from recovered specs and record the baseline.
- **Prerequisites:** prepared Slice 05/06 docs and owner approval of Milestone 1.
- **Spec:** all current project and critical spec documents.
- **Expected modules:** Next.js app, Prisma config, test setup, root agent instructions, environment template.
- **Tests:** install/build smoke test; secret scan; lockfile presence.
- **Acceptance:** clean install, locked dependency versions, strict TypeScript, no real secrets or participant data.
- **Dependencies:** none.
- **Blocks production:** yes.

### Stage 2: Next.js, TypeScript and database foundation

- **Objective:** establish the app, PostgreSQL adapter, Docker Compose and test tooling.
- **Prerequisites:** Stage 1; Node and Prisma versions verified.
- **Spec:** architecture, database and project spec.
- **Expected modules:** app shell, database client, Docker Compose, Vitest/Playwright config.
- **Tests:** build, database health, container health and initial migration.
- **Acceptance:** app starts on `127.0.0.1:3000`, DB is internal, build passes.
- **Dependencies:** Stage 1.
- **Blocks production:** yes.

### Stage 3: Prisma schema and migrations

- **Objective:** implement logical tables and constraints with migration safety.
- **Prerequisites:** Stage 2.
- **Spec:** `DATABASE.md`, CSV and permissions specs.
- **Expected modules:** `prisma/schema.prisma`, migrations, seed factory, DB repositories.
- **Tests:** constraints, enum values, active-file uniqueness, size boundary, migration/rollback.
- **Acceptance:** shadow DB differs from main, migrations apply cleanly, no plaintext team codes.
- **Dependencies:** Stages 1-2.
- **Blocks production:** yes.

### Stage 4: Authentication and role permissions

- **Objective:** implement team HMAC login, staff Argon2id login, sessions and server authorization.
- **Prerequisites:** Stage 3; D-38 code normalisation; SECURITY.md values (T-01/T-02/T-07).
- **Spec:** decisions D-25, permissions, security spec.
- **Expected modules:** auth utilities, team/staff sessions, CSRF, rate limit and authorization middleware.
- **Tests:** HMAC normalization, wrong codes, reset invalidation, staff hashes, cross-role denial, session expiry.
- **Acceptance:** generic login errors, no identity supplied by the client, default deny, staff passwords never logged.
- **Dependencies:** Stages 2-3.
- **Blocks production:** yes.

### Stage 5: Kodikos design system

- **Objective:** implement dark/light tokens and replaceable brand component.
- **Prerequisites:** Stage 2.
- **Spec:** project spec, theme/brand decisions.
- **Expected modules:** CSS tokens, theme provider, brand component, shadcn primitives and layouts.
- **Tests:** accessibility contrast, theme switching, mobile layouts and asset swap.
- **Acceptance:** both themes meet accessible contrast, four brand colors remain stable, placeholder logo is replaceable.
- **Dependencies:** Stage 2; parallel with Stages 3-4.
- **Blocks production:** accessibility and branding gate, yes.

### Stage 6: CSV import and team management

- **Objective:** preview and safely import teams/participants and manage codes.
- **Prerequisites:** Stage 4 and database schema.
- **Spec:** `CSV_IMPORT_SPEC.md`, permissions.
- **Expected modules:** parser, preview, import transaction, code reset, team/participant lists.
- **Tests:** malformed CSV, duplicates, conflicts, direction marks, BOM, re-import, rotation and synthetic data.
- **Acceptance:** preview is non-destructive, re-import is idempotent, no raw code is exposed, check-in never affects eligibility.
- **Dependencies:** Stages 3-4.
- **Blocks production:** yes.

### Stage 7: Submission guidelines and team portal

- **Objective:** show exactly five deliverables and enforce the configured submission period.
- **Prerequisites:** stages 4-6.
- **Spec:** project and submission rules.
- **Expected modules:** period settings, team dashboard, link forms, completion status, read-only post-close view.
- **Tests:** activation, disabled period, open/closed boundaries, timezone display and team ownership.
- **Acceptance:** exactly five items, no edits after closing, incomplete teams are visible to staff.
- **Dependencies:** Stages 4-6.
- **Blocks production:** yes.

### Stage 8: PDF upload and validation

- **Objective:** stream and safely publish three independently capped PDFs.
- **Prerequisites:** Stage 7 and chosen PDF library.
- **Spec:** architecture, database, security and testing documents.
- **Expected modules:** upload route, temp/final storage, structural validator, atomic file replacement, cleanup, authorized download route.
- **Tests:** exact boundary, 0-byte, false length, renamed/truncated PDFs, atomic failure, cleanup, cross-team access and mentor access.
- **Acceptance:** 20,971,520 bytes accepted; 20,971,521 rejected; no partial/visible failure; authenticated download only.
- **Dependencies:** Stages 4, 7.
- **Blocks production:** yes.

### Stage 9: Submission versions and deadline locking

- **Objective:** preserve replacement history and lock server-side writes at closing.
- **Prerequisites:** Stages 7-8.
- **Spec:** submission rules and database constraints.
- **Expected modules:** active/replaced file states, submission snapshots, period lock enforcement and audit events.
- **Tests:** replace while open, replacement failure, closing-boundary race, post-close writes and file restoration.
- **Acceptance:** every write checks server time; previous valid file survives failed replacement.
- **Dependencies:** Stages 7-8.
- **Blocks production:** yes.

### Stage 10: GitHub App integration

- **Objective:** verify repository state and investigate post-declining deadline activity.
- **Prerequisites:** Slice 05 verification and a real GitHub App/test installation.
- **Spec:** GitHub verification and submission rules.
- **Expected modules:** App auth, webhook handler, delivery table, reconcile job, activity API and status UI.
- **Tests:** signature, replay, duplicate delivery, missing delivery, late delivery, before/after closing timestamps and API outage.
- **Acceptance:** API failures are Inconclusive; initial SHA is informational; only post-close activity is violation evidence.
- **Dependencies:** Stages 7-9.
- **Blocks production:** yes.

### Stage 11: Mentor dashboards

- **Objective:** provide least-privilege mentor views and assignments.
- **Prerequisites:** Stages 7-10 and permissions.
- **Spec:** permissions and project spec.
- **Expected modules:** mentor team list, relevant PDF viewer, GitHub status view, design URL and submission status.
- **Tests:** each mentor route, file download and team-name privacy.
- **Acceptance:** Business sees Business + Evidence only; Marketing sees Marketing; Technical sees GitHub + technical information.
- **Dependencies:** Stages 4, 7-10.
- **Blocks production:** yes.

### Stage 12: Evaluation and scoring

- **Objective:** collect server-validated mentor scores and calculate totals.
- **Prerequisites:** Stage 11.
- **Spec:** scoring decisions and permissions.
- **Expected modules:** score forms, criterion constants, transaction/service, rankings, audit log.
- **Tests:** all maxima, invalid values, cross-mentor writes, missing evidence, tie rank and publication gate.
- **Acceptance:** total never exceeds 100; only Business writes validation; one score per team/criterion.
- **Dependencies:** Stages 7-11.
- **Blocks production:** yes.

### Stage 13: Admin dashboard

- **Objective:** operate the entire platform.
- **Prerequisites:** Stages 6-12.
- **Spec:** project, permissions and security.
- **Expected modules:** CSV import, code reset, period activation, staff accounts, GitHub overview, all-file access, publication and audit log.
- **Tests:** period controls, code reset audit, publication, staff account lifecycle and admin authorization.
- **Acceptance:** every mutating action is authorized and audited; no destructive code reset is silent.
- **Dependencies:** all prior stages.
- **Blocks production:** yes.

### Stage 14: Public rankings

- **Objective:** publish rankings to participants, mentors and admin.
- **Prerequisites:** Stage 12 and publication controls.
- **Spec:** ranking decisions.
- **Expected modules:** ranking snapshot/read model, tie handling and publication route.
- **Tests:** hidden before publish, visible after publish, ties, score changes before publication.
- **Acceptance:** ranking is derived only from stored scores and cannot be submitted by client.
- **Dependencies:** Stages 12-13.
- **Blocks production:** yes.

### Stage 15: Security and automated testing

- **Objective:** close the security and test matrix gaps.
- **Prerequisites:** functional stages 4-14.
- **Spec:** `SECURITY.md`, `TESTING.md`.
- **Expected modules:** security headers, origin/CSRF protections, secret handling, audit review and test suites.
- **Tests:** full Vitest and Playwright suites, authorization fuzzing and Cloudflare/manual upload.
- **Acceptance:** no critical authorization/file leak; full required test matrix passes; no secrets in logs.
- **Dependencies:** Stages 4-14.
- **Blocks production:** yes.

### Stage 16: Docker production simulation

- **Objective:** reproduce production in Docker with persistent volumes and real limits.
- **Prerequisites:** Stage 15.
- **Spec:** deployment and Docker decisions.
- **Expected modules:** production Dockerfile, Compose, healthchecks, environment template and volume layout.
- **Tests:** cold start, restart, migration, upload, file persistence, DB backup and restore simulation.
- **Acceptance:** app and DB survive container restart; no public DB port; storage remains persistent.
- **Dependencies:** Stage 15.
- **Blocks production:** yes.

### Stage 17: OpenScaler deployment

- **Objective:** deploy to the VM with internal app/db networking.
- **Prerequisites:** Stage 16; VM capacity and secrets prepared.
- **Spec:** deployment spec.
- **Expected modules:** VM Compose service, persistent volumes, backup mechanism and environment secrets.
- **Tests:** service health, 20 MiB upload local to host, DB/file backup and restore.
- **Acceptance:** app listens only at `127.0.0.1:3000`, DB private, tunnel target unchanged.
- **Dependencies:** Stage 16.
- **Blocks production:** yes.

### Stage 18: Existing Cloudflare Tunnel integration

- **Objective:** expose the app through the existing tunnel without recreating credentials or hostname.
- **Prerequisites:** Stage 17.
- **Spec:** D-07 and deployment spec.
- **Expected modules:** tunnel service target configuration only.
- **Tests:** real-hostname 20 MiB PDF upload, no 413, TLS/hostname and unauthorized route checks.
- **Acceptance:** existing tunnel remains intact and points to `127.0.0.1:3000`.
- **Dependencies:** Stage 17.
- **Blocks production:** yes.

### Stage 19: Backup, restore and rollback testing

- **Objective:** prove database/upload/HMAC recovery and application rollback.
- **Prerequisites:** Stages 16-18.
- **Spec:** deployment and security specs.
- **Expected modules:** backup scripts/runbooks, restore procedures and release rollback notes.
- **Tests:** restore database + matching upload volume, HMAC key restore, old release rollback and destructive guardrails.
- **Acceptance:** restored system opens expected records/files; HMAC key is never stored with database dumps; rollback has tested procedure.
- **Dependencies:** Stages 16-18.
- **Blocks production:** yes.

## 11. Token-efficient OpenCode workflow

### Session entry point

Every session should first read only:

- `STATE.md` or `PROGRESS.md`
- `HANDOFF.md` if resuming
- root `AGENTS.md`
- `DECISIONS.md` or permanent decisions copy

Do not load all specs via the OpenCode `instructions` array.

### Task-specific reads

- CSV work: `CSV_IMPORT_SPEC.md` plus database and permissions.
- Auth: decisions D-25, security and permissions.
- Upload: architecture, database, security, test matrix and PDF/submit skills.
- GitHub: GitHub verification and submission rules.
- Scoring: project spec, permissions and scoring decisions.
- Deployment: deployment spec and Docker/Tunnel skills.

### Execution rules

- Run one implementation milestone at a time.
- Keep changes small and focused.
- Reuse existing components and utilities; do not regenerate working code.
- Target the touched module test first, then run the milestone gate.
- Run full Vitest/Playwright suites only at milestone gates and before production gates.
- Update `PROGRESS.md` after every milestone and `DECISIONS.md` only for a newly confirmed decision.
- Resume by reading checkpoint status, current milestone and relevant docs, not the full repository.
- After context compaction or model switching, re-read only `PROGRESS.md`, `DECISIONS.md`, root `AGENTS.md` and the active spec.
- Avoid repetitive explanations and broad repository searches.
- Pin external skill commits and review scripts before loading.

## 12. Critical risks

1. **HMAC key loss or rotation:** can invalidate every team code; key and database backup must be separate.
2. **Post-deadline GitHub false positive:** repository activity APIs and timestamps may be incomplete or inconclusive.
3. **PDF acceptance inconsistency:** filename/MIME alone is insufficient; structural validation and exact byte boundaries are mandatory.
4. **Upload interruption:** atomic publishing and previous-file preservation must be implemented correctly.
5. **Cross-team file exposure:** team ownership must come from session identity on every route.
6. **Next.js/Prisma compatibility:** no official compatibility matrix and no implementation smoke test yet.
7. **Cloudflare upload behavior:** live tunnel verification is mandatory, even though 20 MiB fits the documented request limit.
8. **Team-code normalization drift:** resolved by D-38 (trim + remove U+200E/U+200F only; case/hyphen/internal-whitespace sensitive); ensure no stale "collapse whitespace" text survives in code or docs.
9. **OpenCode skill configuration:** v2.3.0 installation/loading remains unverified.
10. **Disk exhaustion:** worst-case uploads plus temporary files and database backups are not yet sized.
11. **Deadline races:** closing comparisons must use one server authority and cover writes in progress.
12. **Mentor scoring leakage:** only the own criterion and relevant files should be visible.

## 13. Exact recommended next action

The next action is **owner review**, not application implementation.

The Slice 05/06 documents, OpenCode config, and focused plan are now prepared in the working tree. Review `IMPLEMENTATION_PLAN.md` (Milestone 1 acceptance criteria), `DECISIONS.md` (D-38 and T-01..T-07), and the four new critical specs. On approval, implement **only Milestone 1** (foundation and dependency smoke test), then stop and report.

No product feature, schema, or implementation prompt should be generated until Milestone 1 passes and is reviewed.
