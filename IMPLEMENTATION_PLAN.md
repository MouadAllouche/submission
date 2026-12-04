# IMPLEMENTATION_PLAN

Focused build plan for the Kodikos Submission Platform. One milestone at a time; each must pass its acceptance gate before the next starts. Do **not** implement application code until the owner approves **Milestone 1**. Detailed rules live in the specs; this file sequences the work.

## Guiding rules
- Inspect the repo before changing it; never regenerate a working module.
- Server-side authorization on every route; default deny.
- Never fake tests, never commit real participant data, preserve DB and uploads, never expose secrets.
- Keep `AGENTS.md` short; read only the relevant spec.
- Unverified real-infrastructure items stay explicitly unverified until tested.

## Milestone sequence

| # | Milestone | Primary specs | Gate (summary) |
|---|---|---|---|
| 1 | **Foundation & dependencies** | PROJECT_SPEC, ARCHITECTURE, AGENTS, TESTING | Install/build/type-check smoke test; lockfile; strict TS; secret scan |
| 2 | **Database & migrations** | DATABASE, CSV_IMPORT_SPEC, PERMISSIONS | Schema/constraints apply cleanly; no plaintext codes; migration/rollback |
| 3 | **Auth & permissions** | DECISIONS D-25/D-38, PERMISSIONS, SECURITY | Code normalisation tests, sessions, Argon2id, rate limits, default-deny |
| 4 | **Design system** | PROJECT_SPEC §9, DECISIONS D-12/D-13/D-29 | Tokens, dark/light, accessible contrast, replaceable brand |
| 5 | **CSV import & team management** | CSV_IMPORT_SPEC, DATABASE | Preview non-destructive; idempotent re-import; no code leakage |
| 6 | **Participant portal** | PROJECT_SPEC, SUBMISSION_RULES | 5 deliverables, period activation/lock, ownership |
| 7 | **Submissions & PDFs** | ARCHITECTURE, SECURITY, TESTING, SUBMISSION_RULES | Exact 20,971,520 B boundary per kind; atomic publish; authorized download |
| 8 | **GitHub verification** | GITHUB_VERIFICATION, SUBMISSION_RULES | Signature/idempotency; correct timestamps; Inconclusive not penalty |
| 9 | **Mentor dashboards** | PERMISSIONS, PROJECT_SPEC | Least-privilege access to only permitted deliverables |
| 10 | **Scoring** | PROJECT_SPEC §6, DECISIONS D-14/D-35 | Maxima enforced; totals <= 100; cross-mentor writes denied |
| 11 | **Admin** | PROJECT_SPEC §7, PERMISSIONS, SECURITY | Every mutation authorized + audited; period/code/staff/publication |
| 12 | **Rankings** | DECISIONS D-10 | Hidden until publish; ties; derived from stored scores only |
| 13 | **Security & automated testing** | SECURITY, TESTING | Full suite; authorization fuzzing; headers; secret scan |
| 14 | **Docker production simulation** | DEPLOYMENT | Restart persistence; internal DB; healthchecks; upload survives |
| 15 | **OpenScaler deployment** | DEPLOYMENT | Bound to 127.0.0.1:3000; DB private; migrations via `migrate deploy` |
| 16 | **Existing Cloudflare Tunnel** | DEPLOYMENT, DECISIONS D-07 | Only service target changed; real 20 MiB upload, no 413 |
| 17 | **Backup / restore / rollback** | DEPLOYMENT, SECURITY | DB + uploads + HMAC key restore; tested rollback |

## Milestone 1 — Foundation & dependencies (first, awaiting approval)

**Goal:** a clean, reproducible application skeleton with pinned versions and a passing smoke test. No product features yet.

**Scope**
- Initialize the app repository and Next.js + TypeScript (strict) project.
- Pin Next.js `^16.5`, Prisma `^7.10.1` for both `prisma` and `@prisma/client`, Tailwind + shadcn/ui, Zod, React Hook Form, Argon2id library, Vitest, Playwright.
- Add lockfile, `.gitignore`, `.env.example` (placeholders only, no real secrets), basic scripts (dev/build/start/lint/typecheck/test).
- Add a minimal app shell and a health route; no business logic.
- Add the install + `prisma generate` + `next build` smoke test.
- Copy/verify `AGENTS.md` and `opencode.jsonc`; confirm shell/external-directory/push-sudo restrictions.
- Record results in `PROGRESS.md`.

**Explicitly out of scope:** schema/migrations, auth, CSV, uploads, GitHub, scoring, deployment.

**Acceptance criteria**
1. Clean install from the lockfile succeeds on Linux Mint; no floating dependencies.
2. `tsc --noEmit` (or equivalent) passes with strict mode.
3. `prisma generate` succeeds with Prisma 7.
4. `next build` succeeds on Next.js 16.5; app starts locally and a health route returns 200.
5. Vitest runs at least one real smoke test; Playwright is configured and launches.
6. No real secrets or participant data in the repo; `.env.example` only; secret scan clean.
7. `AGENTS.md` remains concise; `opencode.jsonc` validates against the V2 schema; `git push *` and `sudo *` are denied, shell asks, external directories ask.
8. Any Next.js/Prisma compatibility failure **stops** the milestone and is reported — not worked around silently.
9. `PROGRESS.md` updated with exact versions, commands run, and results.

**Open verification before/at this milestone**
- Confirm Next.js 16.5 and Prisma 7.10.1 co-install and build together.
- Choose and record the exact Node LTS image/tag and PostgreSQL image tag for later Docker work.
- Confirm the selected Argon2id and PDF tooling can be installed/pinned (PDF tooling itself is used in Milestone 7).

## Stop point
After Milestone 1 (or after reviewing this plan), stop and report before any Milestone 2 work. No application code beyond the approved milestone.
