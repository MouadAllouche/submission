# PROGRESS

Single source of truth for current state and next action. Update after every milestone. Keep it short.

## Current checkpoint
- **Date:** 2026-12-04
- **Phase:** Preparation (Slices 05–06 documents) complete in the working tree. Application implementation **not started**.
- **Blocker:** Awaiting owner approval of `IMPLEMENTATION_PLAN.md` / Milestone 1.
- **Next action:** Owner reviews the prepared docs and approves (or revises) Milestone 1. Do not write application code before that.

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
| 1 | Foundation & dependencies | PENDING APPROVAL |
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
- Next.js 16.5 + Prisma 7.10.1 mutual compatibility (smoke test is Milestone 1).
- Exact OpenScaler VM access/disk; exact Node/PostgreSQL image tags.
- HMAC key backup/rotation execution.
- PDF validator (`qpdf --check`) behaviour against the real test corpus.
- OpenCode manual skill copy/loading on v2.3.0.

## Session resume
Read only: this file, `AGENTS.md`, `DECISIONS.md`, and the spec for the active milestone. Do not reload the full repository.
