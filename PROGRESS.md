# PROGRESS

Single source of truth for current state and next action. Update after every milestone. Keep it short.

## Current checkpoint
- **Date:** 2026-12-04
- **Phase:** Milestone 1 (Foundation & dependencies) implemented and locally verified; awaiting owner review.
- **Blocker:** Owner review of the Milestone 1 acceptance report. Milestone 2 must not start until approved.
- **Next action:** Owner reviews Milestone 1 results, then approves Milestone 2 (Database & migrations).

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
| 1 | Foundation & dependencies | DONE LOCALLY — AWAITING REVIEW |
| 2 | Database & migrations | NOT STARTED |
| 3 | Auth & permissions | NOT STARTED |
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
