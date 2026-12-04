# Kodikos Next Steps

**Checkpoint:** Slices 00-04 complete in the archive; Slice 05/06 documents and OpenCode resources prepared in the working tree. Application implementation has **not** started.  
**Constraint:** Do not start application coding until the owner approves Milestone 1.

## 1. Team-code decision is closed (O-06)
**RESOLVED by D-38 — do not ask the organizers again.** Team codes are case-sensitive and hyphen-sensitive.

Normalisation is exactly:

1. Trim leading and trailing whitespace.
2. Remove only U+200E and U+200F.
3. Preserve capitalisation and hyphens.
4. Do not collapse internal whitespace.
5. Do not apply Unicode NFC/NFKC.
6. Do not change, remove or fold any other character.

A lowercase or hyphenless variant produces a different digest and does not authenticate. The observed `XXXX-XXXX` pattern is warning-only, not a validation gate.

## 2. Slice 05 specification set — prepared
Created in `agent-instructions/`:

1. `SUBMISSION_RULES.md`
2. `GITHUB_VERIFICATION.md`
3. `SECURITY.md`
4. `TESTING.md`

They incorporate: exactly 2 URLs + 3 PDFs; 20 MiB = 20,971,520 bytes per PDF; single-request authenticated uploads; signature + structural PDF validation; evidence PDF with clickable video URLs; pre-closing commits allowed; API failure = Inconclusive; Business mentor scores validation 0-5 from the evidence PDF; Africa/Algiers; admin-configured/activated period; D-38 code normalisation.

## 3. Technical flags — status
| Item | Status |
|---|---|
| GitHub activity timestamp + permission | PARTIALLY verified (S34-S38): Contents:read + Metadata:read; `timestamp` present; exact refs updating `pushed_at` still unverified |
| GitHub App installation/permission change | DOCUMENTED (GITHUB_VERIFICATION §3); real installation test remains |
| PDF structural-validation library | PROPOSED T-04: `qpdf --check`; reject exit 2/encrypted; >=1 page; verify test corpus |
| Next.js 20 MiB upload behaviour | RESOLVED (S39-S41): no built-in Route Handler limit; avoid `proxy.ts`; test boundary |
| Session lifetime / rate limits | PROPOSED T-01/T-02/T-07; finalise at Milestone 3 |
| HMAC key backup/rotation | REQUIREMENT documented (DEPLOYMENT §9); execution/test remains |
| Rules acknowledgement (P-07) | PROPOSED, non-blocking; decide before Milestone 6 |
| Disk capacity | PROPOSED T-06: 40 GiB min / 60 GiB recommended; verify actual VM |

Do not invent resolutions. Real-infrastructure checks are separate gates.

## 4. Slice 06 resources — prepared
- Root `AGENTS.md` (concise).
- V2-native `opencode.jsonc` (ordered `permissions`, shell ask, deny `git push *`/`sudo *`, external_directory ask, `.env` guarded).
- `PROGRESS.md`.
- Permanent `DECISIONS.md` at root.
- `DEPLOYMENT.md`.

Still to verify in the environment: manual skill copying/loading by skill ID on v2.3.0; Docker Compose v2 and exact Node LTS/PostgreSQL tags; VM disk capacity; existing Cloudflare Tunnel target `127.0.0.1:3000`; real 20 MiB upload.

## 5. Implementation prompts — after Milestone 1 approval
Prepare `03_OPENCODE_IMPLEMENTATION_PROMPTS.md` as each milestone approaches, covering:

1. Foundation and requirements recovery.
2. Database and migrations.
3. Auth and permissions.
4. Design system.
5. CSV import and team management.
6. Participant portal.
7. Submissions and PDF uploads.
8. GitHub verification.
9. Mentor dashboards and scoring.
10. Admin and rankings.
11. Security/testing.
12. Docker, deployment, and backup/restore.

## 6. Application milestone order (authoritative: `IMPLEMENTATION_PLAN.md`)
1. Foundation and dependencies.
2. Database and migrations.
3. Auth and permissions.
4. Design system.
5. CSV import and team management.
6. Participant portal.
7. Submissions and PDFs.
8. GitHub verification.
9. Mentor dashboards.
10. Scoring.
11. Admin.
12. Rankings.
13. Security and automated testing.
14. Docker production simulation.
15. OpenScaler deployment.
16. Existing Cloudflare Tunnel.
17. Backup, restore and rollback.

## 7. First implementation gate (Milestone 1)
Before any product code, run and record an installation/build smoke test confirming:

- Clean install from the lockfile on Linux Mint.
- Next.js `^16.5` builds.
- Prisma `^7.10.1` installs (`prisma` and `@prisma/client` on the same range) and `prisma generate` succeeds.
- Strict TypeScript passes; Vitest runs a real smoke test; Playwright launches.
- No secrets or participant data committed; secret scan clean.
- Any Next.js/Prisma mutual-compatibility failure **stops** implementation immediately.

Full acceptance criteria are in `IMPLEMENTATION_PLAN.md`.

## 8. Smallest useful skill set
Do not install every available skill. Start with:

- `prisma-orm-setup`
- `prisma-client-api`
- `shadcn`
- `docker-compose-patterns`
- `docker-build-strategies`
- Version-matched Next.js documentation/`AGENTS.md`

Add milestone-specific skills only (PostgreSQL schema, Prisma CLI, Vitest/Playwright, GitHub webhooks, Docker guardrails). Generate custom Kodikos skills only after their input specs exist and verify loading in OpenCode v2.3.0.

## Exact next action
Owner reviews `IMPLEMENTATION_PLAN.md` and the prepared specs. On approval, implement **only Milestone 1**, record the result in `PROGRESS.md`, then stop and report before Milestone 2.
