# PROJECT_SPEC (Slice 04, v1)

Product: **Kodikos Submission Platform** (D-01). Single Next.js + TypeScript app, PostgreSQL + Prisma, Docker Compose on the OpenScaler VM behind the existing Cloudflare Tunnel. This is a spec; the application is built later from prompts. Decisions: `../DECISIONS.md`.

## 1. Stack (versions: D-36)
- Next.js `^16.5` (16.5.0 released 2026-12-02; a security patch on 16.5.x is announced for 2026-12-15, so lockfile must take the latest 16.5.x). Node >= 20.9 (Next.js docs; use the Node LTS in the Docker image, verify in Slice 06).
- Prisma ORM **7** pinned `^7.10.1` for both `prisma` and `@prisma/client` (7.10.1 = latest stable at preparation time). Do NOT install Prisma 8 (still release candidate; its CLI does not read `schema.prisma`). Prisma skills that default to 8 must be overridden (F-10). Prisma 7 requires Node >= 20.19.0 (recommended 22.x), ESM, the `prisma-client` generator with required `output`, `prisma.config.ts`, and `@prisma/adapter-pg` (S47-S48).
- Tailwind CSS + shadcn/ui, Zod, React Hook Form, Argon2id (staff passwords), Vitest + Playwright.
- OpenCode v2.3.0 (D-28) builds the app; V2-native config only.

## 2. Roles
Team (shared code, no per-participant account), Admin, Business mentor, Marketing mentor, Technical mentor. Matrix in `PERMISSIONS.md`.

## 3. Team deliverables (exactly five, D-31)
| # | Deliverable | Kind | Rule |
|---|---|---|---|
| 1 | GitHub repository URL | link | Valid `https://github.com/{owner}/{repo}` URL; verified per `GITHUB_VERIFICATION.md` (Slice 05, D-26/D-27) |
| 2 | Design system + UI/UX URL | link | Valid http(s) URL |
| 3 | Marketing strategy | PDF | kind `marketing` |
| 4 | Business document | PDF | kind `business` |
| 5 | Problem-validation evidence | PDF | kind `evidence` (required, separate from business, D-33) |

- Three PDF files, PDF only. Each max **20 MiB = 20,971,520 bytes**, independent per file, no aggregate limit. <= accepted, > rejected. UI shows `20 MiB`.
- Standard authenticated single-request upload, no chunking/resumable (D-32).
- The evidence PDF may contain research, laws, statistics, surveys, logs, screenshots. Videos are **clickable URLs inside the evidence PDF** with a short description; raw video upload is not supported (D-33).
- A team is "complete" when all five exist; incomplete submissions are allowed until closing and are flagged to staff.

## 4. Submission period (D-31, D-09, D-12)
Admin sets `opens_at`, `closes_at` (stored UTC, shown Africa/Algiers) and an `activated` flag. No default dates. **Submissions are disabled until configured AND activated.** Teams edit/replace deliverables until `closes_at` (server time); afterwards everything is locked automatically. Commits to the repo before closing are allowed (D-27).

## 5. Team flow
Enter team code (rate limited, generic errors) -> team dashboard: five deliverable cards with status, size, upload time, replace -> read-only view after closing. Teams see their own scores/ranking only when the admin publishes (D-10).

## 6. Scoring (D-14, F-08 resolved by D-35)
Total 100: Business 50 + Problem validation 5 (both by Business mentor) + Marketing 20 + Technical 25.
- Business mentor scores the Business document (0-50) and, separately, **evaluates the Problem-Validation Evidence PDF for the additional 0-5 points**. Uploading the evidence PDF alone awards nothing. A missing evidence PDF can still be scored by the mentor (expected 0).
- Marketing mentor 0-20, Technical mentor 0-25. Each mentor can write only their own criteria. Max values enforced server-side; scores are integers or the decimal step set in Slice 05 (propose integers).
- Total = sum; ties allowed (same rank). Ranking visible to participants/mentors/admin only after the admin publishes (D-10).

## 7. Admin features
CSV import with preview and safe re-import (`CSV_IMPORT_SPEC.md`), team code reset (shown once), staff accounts, submission period, publish/unpublish ranking, audit log view, GitHub verification overview, all files.

## 8. CSV check-in fields (O-02 resolved, D-34)
`Checked In`, `Checked In At`, `Check-in Method` are stored as **informational metadata only**, never used for eligibility, access or scoring (D-18). Raw date text is preserved as imported (it is ambiguous, e.g. `12/3/2026`); no guessed parsed date is stored.

## 9. Visual identity
Kodikos brand colours `#35174C`, `#9741DA`, `#F5ECFB`, `#FFFFFF` (+ neutrals for accessibility), dark and light themes (default follows OS), shared CSS tokens, replaceable brand component and placeholder logo files (D-12, D-13, D-29). Accessible contrast in both themes.

## 10. Not yet decided / open
- O-06 is RESOLVED (D-38): codes are case-sensitive and hyphen-sensitive. Normalisation is trim + remove U+200E/U+200F only; capitalisation, hyphens, internal whitespace and all other characters are preserved. Exact digest match after that.
- O-05 official logo (non-blocking placeholder, D-29); P-07 rules versioning (PROPOSED, non-blocking); F-02/F-05 remaining GitHub timestamp/installation details (Slice 05); F-09 disk (Slice 06). Proposed engineering defaults are in `DECISIONS.md` (T-01..T-07) and are not organizer-confirmed.
- Event dates and final rules are never invented (D-30).
