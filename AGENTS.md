# Kodikos Submission Platform — Agent Instructions

Short entry point. Read only the spec that matches the task; do not load every document. `DECISIONS.md` is authoritative when documents disagree.

## Product in one paragraph
Single Next.js + TypeScript app for a student club competition. Teams log in with a shared team code and submit exactly **2 URLs + 3 PDFs**. Mentors score Business/validation, Marketing and Technical. Admin imports teams from CSV, controls the submission period, publishes rankings, and reviews GitHub activity. PostgreSQL + Prisma, Docker Compose on an OpenScaler VM behind the **existing** Cloudflare Tunnel. Timezone Africa/Algiers.

## Stack / versions (do not drift)
- Next.js `^16.5` (take latest 16.5.x via lockfile), TypeScript strict.
- Prisma `^7.10.1` for both `prisma` and `@prisma/client` (same range). Do **not** install Prisma 8.
- PostgreSQL, Tailwind CSS + shadcn/ui, Zod, React Hook Form.
- Argon2id for staff passwords only. Vitest + Playwright.
- OpenCode v2.3.0; V2-native config only. Node LTS compatible with Next.js 16.5.
- Next.js 16.5 + Prisma 7.10.1: no official compatibility matrix — run install + `prisma generate` + `next build` smoke test first and stop on failure.

## Non-negotiable rules
- **Team codes:** case-sensitive and hyphen-sensitive. Normalise only by trimming leading/trailing whitespace and removing U+200E/U+200F. Never fold case, never remove hyphens, never collapse internal whitespace, never apply NFC/NFKC. Store only HMAC-SHA-256 digest (`TEAM_CODE_HMAC_KEY`); never plaintext.
- **Deliverables:** exactly 2 URLs (GitHub repo, design/UI-UX) + 3 PDFs (marketing, business, evidence). PDF only.
- **Upload:** 20 MiB = **20,971,520 bytes per PDF**, independent, no aggregate limit. Single authenticated request, streamed, no chunking/resumable. Validate signature **and** structure; never trust MIME/extension. Atomic publish; failed upload keeps previous file.
- **Submission period:** admin-configured and activated; disabled by default; server-time enforcement; locked after close.
- **GitHub:** commits before closing are allowed; only activity timestamped after closing can be a violation; API/permission failure or missing installation = Inconclusive, never a penalty.
- **Scoring:** Business 50 + validation 5 (from Evidence PDF) + Marketing 20 + Technical 25 = 100. Server-enforced; upload alone awards zero.
- **Authorization:** default deny, server-side on every route; team identity from session only; never from client-supplied IDs.
- **Secrets:** never commit, log, or expose codes, passwords, tokens, HMAC/GitHub keys.
- **Data:** never commit real participant data or real team codes; use synthetic fixtures.

## Workflow
1. Read `PROGRESS.md` and the relevant spec only.
2. One milestone at a time; inspect before modifying; never regenerate working modules.
3. Make small, focused changes consistent with existing structure.
4. Test the touched module, then run the milestone gate (see `agent-instructions/TESTING.md`).
5. Update `PROGRESS.md` after a milestone; update `DECISIONS.md` only for a newly confirmed decision.
6. Do not fabricate test results or mark unverified real-infrastructure checks as passed.

## Where to read
- Decisions, flags, proposed defaults: `DECISIONS.md`
- Product/deliverables/roles/scoring: `agent-instructions/PROJECT_SPEC.md`
- Architecture/auth/upload: `agent-instructions/ARCHITECTURE.md`
- DB schema: `agent-instructions/DATABASE.md`
- Roles/authorization: `agent-instructions/PERMISSIONS.md`
- Team-facing rules: `agent-instructions/SUBMISSION_RULES.md`
- GitHub verification: `agent-instructions/GITHUB_VERIFICATION.md`
- Security: `agent-instructions/SECURITY.md`
- Tests: `agent-instructions/TESTING.md`
- Deploy/backup/rollback: `agent-instructions/DEPLOYMENT.md`
- CSV import: `agent-instructions/CSV_IMPORT_SPEC.md`
- Sources: `agent-instructions/SOURCES.md`

## Current state
Preparation Slices 00–04 complete; Slice 05/06 documents now prepared in `agent-instructions/`. Application code does **not** exist yet. Do not start implementation until the owner approves the first milestone in `IMPLEMENTATION_PLAN.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
