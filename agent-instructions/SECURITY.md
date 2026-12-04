# SECURITY

Security requirements and proposed defaults for the Kodikos Submission Platform. Binding rules come from `../DECISIONS.md` (D-04, D-17, D-25, D-31, D-32, D-38). Values marked **PROPOSED** (T-01..T-07 in `DECISIONS.md`) are engineering defaults, not organizer-confirmed; changing one requires recording the decision.

## 1. Threat model (summary)
- Untrusted public traffic through the Cloudflare Tunnel.
- Untrusted team input: team codes, URLs, CSV files, PDFs, filenames.
- Cross-team data exposure is the highest-impact risk (files, links, scores).
- Deadline bypass (uploads/edits after closing) and GitHub false positives.
- Secret compromise: team-code HMAC key, session secret, GitHub App key, DB credentials.
- Resource exhaustion: oversized/slow uploads, temp-file buildup, disk exhaustion, login brute force.

## 2. Authentication
### Teams
- Shared team code -> normalise per D-38 (trim, remove U+200E/U+200F, preserve case/hyphens/internal whitespace; no NFC) -> HMAC-SHA-256 with `TEAM_CODE_HMAC_KEY` -> lookup by UNIQUE digest (D-25).
- Only the digest is stored; plaintext codes are never stored, logged, returned, or exported.
- Generic error for unknown/invalid code; constant outward behaviour; no hint whether a code exists.
- Administrator code reset replaces the digest and shows the new code once; audit logged.

### Staff
- Email + password; passwords hashed with **Argon2id** (never for team codes).
- **PROPOSED T-03:** m=19,456 KiB, t=2, p=1 (OWASP baseline). Verify the chosen library's parameter encoding and tune only with a recorded decision.

### Sessions (PROPOSED T-01)
- Opaque 256-bit random token; store only its SHA-256 hash in `sessions.token_hash`.
- Cookie `__Host-kodikos_session`: `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Domain`.
- Team: absolute 24 h / idle 12 h. Staff: absolute 12 h / idle 2 h. Rotate on login; invalidate on logout/reset.
- Session carries `subject_type` and `team_id`/`staff_id`; the client never supplies identity. Activity is server-side; the DB is authoritative for expiry.

### CSRF (PROPOSED T-07)
- `SameSite=Lax` cookie plus strict `Origin` / `Sec-Fetch-Site` validation on every mutating request (non-GET). Reject missing or mismatched origin for state-changing routes. GitHub webhooks are exempt from cookie CSRF but must pass signature verification.

### Rate limits (PROPOSED T-02)
- Login: 10 attempts / 15 min per IP and 5 failed attempts / 15 min per code digest.
- Upload: 6 / 10 min and 20 / hour per team; one concurrent upload per team.
- Limits are enforced server-side; responses remain generic. Distributed limits may be in-process for a single instance; document the limitation.

## 3. Authorization
- Default deny. Every route and file download checks the session and the role/ownership matrix in `PERMISSIONS.md`.
- Team identity/ownership always derives from the session; never from a client-supplied team id, filename, or path.
- Cross-team access returns a generic not-found (no existence oracle).
- Period checks are enforced on every write, using server time; do not rely on UI state.
- Staff scoring is least-privilege: each mentor writes only their own criteria; admin override is audited.

## 4. File upload hardening (D-31, D-32)
- Route Handler on the Node runtime; **not** a Server Action; do **not** route uploads through `proxy.ts`/middleware (F-07: `proxyClientMaxBodySize` default 10 MB silently truncates).
- Stream the body; enforce **20,971,520 bytes** while counting bytes received (do not trust `Content-Length` alone). Abort early when exceeded.
- Write to a non-public temp file on the same volume as final storage (`uploads/tmp`), compute SHA-256 while streaming, never buffer the whole file in memory.
- Reject 0-byte files; validate PDF signature (`%PDF-`) and structure with **`qpdf --check`** (PROPOSED T-04): reject exit code 2, reject encrypted/password-protected files, require at least one page. Never trust MIME type or extension.
- Atomic publish: `rename` temp -> `uploads/files/<team_id>/<kind>/<uuid>.pdf`, then DB transaction to activate the new row and mark the prior one replaced; delete the old blob only after commit. Failure preserves the previous valid file and removes the temp file.
- Orphan temp cleanup on failure plus scheduled sweep. **PROPOSED T-05:** remove temp entries older than 6 h; interval configurable via `TMP_MAX_AGE`.
- Files are never placed under `public/`. Downloads go through an authorized route that re-checks role/kind/team.
- Download response: `Content-Type: application/pdf`, sanitised `Content-Disposition`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`.
- Rate limit uploads; bound concurrent uploads per team.

## 5. Input and output
- Validate all input with Zod at the server boundary (bodies, params, query, forms). Client validation is convenience only.
- HTML output is escaped by the framework; never inject user HTML. URLs are validated (http/https only) and rendered safely.
- CSV import: parse in memory, preview before commit, transaction on confirm, never execute cell content. Reject or warn per `CSV_IMPORT_SPEC.md`; never guess ambiguous dates.
- Structured logs must exclude team codes, passwords, session tokens, App keys, webhook secrets, and file contents.
- Generic error messages outward; detailed diagnostics only in server logs without secrets.

## 6. Secrets and key management
- Secrets via environment (`.env` not committed) or a secret store; never in git, images, logs, error pages, or database dumps.
- `TEAM_CODE_HMAC_KEY`: dedicated secret; **back up separately from the database** (F-03). Loss/rotation invalidates all digests and forces a reset of every team code. Document rotation as: generate new key -> reset all codes -> invalidate sessions.
- `SESSION_SECRET`, GitHub App private key and webhook secret, DB credentials: separate secrets, backed up securely, rotated with a tested procedure.
- Never print secrets in CI logs. Use secret scanning before release.

## 7. Transport and HTTP hardening
- HTTPS is terminated at Cloudflare; the app listens on `127.0.0.1:3000` behind the existing Tunnel.
- Send `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a restrictive `Content-Security-Policy` / `frame-ancestors` suitable for the app. No third-party scripts unless reviewed.
- PostgreSQL is never published; only `app` and `db` on an internal Docker network.

## 8. Infrastructure
- Containers run as a non-root user where possible; minimal runtime image; no Docker socket mounted into the app.
- Keep Node LTS, base images, and dependencies patched; lockfile committed.
- Persistent volumes: `pgdata` and `uploads` (temp + files on one volume for atomic rename).
- Disk headroom and temp cleanup are security-relevant (availability). See T-06 in `DEPLOYMENT.md`.

## 9. Audit and monitoring
- Audit log (no secrets): admin logins/actions, code resets, CSV imports, period changes, score changes, publication, GitHub status review.
- Do not log request bodies for auth or upload endpoints.
- Alert/monitor: repeated login failures, upload rate-limit hits, disk usage, failed migrations, webhook signature failures, GitHub API errors.

## 10. Backups and recovery
- Back up the database and the `uploads` volume; keep the HMAC key and other secrets in a **separate** secure backup.
- Encrypt backups at rest; restrict access. Test restore of DB + matching uploads and the HMAC key.
- A backup that cannot restore team-code logins is incomplete.

## 11. Verification
- Every control above has a corresponding test in `TESTING.md` (authorization fuzzing, boundary uploads, renamed/truncated PDFs, cross-team access, rate limits, secret scanning).
- Real-infrastructure checks (Cloudflare 20 MiB upload, GitHub App installation, backup/restore) are explicit manual gates, not assumed from unit tests.
