# SUBMISSION_RULES

Authoritative team-facing rules for the Kodikos Submission Platform. Derived from `../DECISIONS.md` (D-09, D-10, D-27, D-30, D-31, D-33, D-38). Where this file and a later confirmed decision disagree, the decision wins. Event dates and the final official rules are supplied by the organizers and are never invented (D-30).

## 1. Who submits
- Each team submits once using its **shared team code**. There are no per-participant accounts (D-08).
- A team code is a secret. It is never displayed back, logged, or exposed by any public API (D-17).
- Team codes are **case-sensitive and hyphen-sensitive** (D-38). Accepted input is the exact code after this normalisation only: trim leading/trailing whitespace, remove U+200E/U+200F, then stop. Lowercase, hyphenless, internally re-spaced or otherwise altered variants are different codes and do not authenticate. Generic error messages are always returned; the platform never reveals whether a code exists.

## 2. What each team submits (exactly five deliverables)
| # | Deliverable | Form | Notes |
|---|---|---|---|
| 1 | GitHub repository URL | link | `https://github.com/{owner}/{repo}`; verified per `GITHUB_VERIFICATION.md` |
| 2 | Design system + UI/UX URL | link | Valid `http(s)` URL |
| 3 | Marketing strategy | PDF (`marketing`) | |
| 4 | Business document | PDF (`business`) | |
| 5 | Problem-validation evidence | PDF (`evidence`) | Required and separate from the business document (D-33) |

- Exactly **2 URLs + 3 PDFs**. No other deliverable kinds are accepted.
- All three PDFs are required for a complete submission. A team may save an incomplete submission while the period is open.
- Incomplete submissions are flagged to staff; they are not silently treated as complete.

## 3. Submission period
- The administrator sets `opens_at` and `closes_at` (stored UTC, displayed Africa/Algiers) and an `activated` flag. There are **no default dates** (D-31).
- **Submissions are disabled until the period is both configured and activated.** Before activation, uploads and link edits are rejected.
- After `closes_at` (server time), everything is locked automatically; clients cannot extend or override this (D-09).
- Teams may edit links and replace PDFs freely while the period is open. Each replacement supersedes the previous file; the previous valid file must survive a failed replacement.

## 4. PDF rules
- Format: PDF only. A file whose content is not a valid PDF is rejected even if it is named `.pdf`. Files are validated by signature **and** structure, never by MIME type or extension alone (D-31, D-32).
- Size: maximum **20 MiB = 20,971,520 bytes per PDF**, applied independently to each of the three PDFs. There is no aggregate limit. `<= 20,971,520` bytes is accepted; `> 20,971,520` bytes is rejected. 0-byte files are rejected. The UI always displays `20 MiB`.
- Upload: one authenticated request per file. Chunked or resumable upload, and any 50 MiB/200 MiB limits, are withdrawn and not supported (D-32).
- Replacement is only possible while the period is open. A failed or interrupted upload must leave the previous valid file untouched and nothing partial visible.

## 5. Problem-validation evidence (deliverable 5)
- Purpose: demonstrate that the problem the team solves actually exists. May contain research papers, laws/regulations, statistics/reports, surveys, system logs, screenshots, and other credible material (D-33).
- Video evidence: teams include **clickable video URLs inside the evidence PDF**, each with a short description of what it shows. Raw video upload is not required and not supported.
- The evidence PDF stays separate from the business document.
- Uploading the evidence PDF awards no points by itself. The Business mentor evaluates it for the additional validation score (0-5) (D-35).

## 6. GitHub rule (deadline-critical)
- Commits and pushes **before** `closes_at` are allowed; a changed commit SHA between initial submission and the deadline is **never** a violation (D-27).
- The platform records the repository state at closing. A violation is only repository activity whose server-provided timestamp is **after** `closes_at`.
- The repository owner must install the Kodikos GitHub App before closing. If it is not installed, or verification is unavailable/unreliable, the result is **Inconclusive**, never an automatic penalty (D-16, F-05).
- If server-provided times disagree or are missing, the result is Inconclusive (F-02).

## 7. Ranking and scores
- Scores and rankings are visible to participants only after the administrator publishes them (D-10).
- Ties share a rank. The total is out of 100: Business 50 + validation 5 + Marketing 20 + Technical 25 (D-14, D-35).
- Scores are written only by the assigned mentor for their own criteria and are enforced server-side.

## 8. Rules versioning (PROPOSED, P-07)
- Proposed, non-blocking: rules are versioned and each team's acknowledgement records the rules version in force.
- Until the organizers confirm or the project explicitly skips this, implementers must not present versioned acknowledgement as a confirmed requirement. If implemented, a new version does not retroactively change submitted work.

## 9. Not supported / out of scope
- Non-PDF uploads, raw video, archives, executables.
- Chunked or resumable uploads.
- Per-participant team accounts.
- Submissions after closing, or any client-side bypass of the period or size checks.
- Inferring alternate team-code formats (case/hyphen folding) when authentication fails.

## 10. Source of truth
- Decisions: `../DECISIONS.md`.
- Upload and validation detail: `ARCHITECTURE.md`, `SECURITY.md`, `DATABASE.md`.
- GitHub detail: `GITHUB_VERIFICATION.md`.
- Test obligations: `TESTING.md`.
