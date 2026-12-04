# ARCHITECTURE (Slice 04, v1)

## 1. Components
Docker Compose, 2 services: `app` (Next.js, port 3000) and `db` (PostgreSQL, internal network only, never published). Existing Cloudflare Tunnel -> `http://<vm>:3000` (change only the service target, D-07). Persistent volumes: `pgdata`, `uploads` (one volume holding both `tmp/` and `files/`). No microservices, no queue; scheduled jobs run inside the app (cleanup sweep, GitHub reconcile).

## 2. Code layout (proposed)
`src/app` (routes, route handlers), `src/lib/auth`, `src/lib/upload`, `src/lib/github`, `src/lib/scoring`, `src/lib/csv`, `src/lib/time`, `src/server/db`, `src/components/brand`, `prisma/`, `tests/`. Business rules live in `src/lib/*` and are unit-tested; route handlers stay thin.

## 3. Authentication
- Team: code -> normalise exactly per D-38 (trim + remove U+200E/U+200F only; case/hyphen/internal-whitespace preserved) -> HMAC-SHA-256 with `TEAM_CODE_HMAC_KEY` -> lookup by UNIQUE digest -> server session (httpOnly, Secure, SameSite=Lax cookie holding an opaque random token; only its hash is stored). Rate limit by IP and by code digest attempt; generic error. Session carries `team_id`; the client never supplies a team id.
- Staff: email + Argon2id password, separate session type, role from DB.
- CSRF: SameSite + Origin check on mutating requests.

## 4. Standard upload flow (D-32, "Upload requirements" in DECISIONS.md)
Route handler `POST /api/team/files/{kind}` (kind = marketing | business | evidence), Node runtime, one request, one PDF.
1. Authenticate session -> team. Check period is activated and open (server time). Else 403/409.
2. Validate `kind`. Reject if not multipart/raw PDF content type shape (never trusted alone).
3. Stream the body; count bytes as they arrive; abort immediately when the count exceeds 20,971,520 (ignore `Content-Length` as proof). Write to `uploads/tmp/<random>.part` (same volume as final storage so rename is atomic). Compute SHA-256 while streaming. No unbounded buffering.
4. After the stream: reject 0 bytes; check `%PDF-` header and structural validity with `qpdf --check` (T-04: reject exit code 2, reject encrypted, require >=1 page); re-check stored size.
5. Atomic publish: `rename` tmp -> `uploads/files/<team_id>/<kind>/<uuid>.pdf`, then in one DB transaction insert the file record (state active) and mark the previous one replaced; delete the old file after commit. Failure at any step: delete tmp, keep previous valid record/file, return a clear error. Nothing partial is ever visible.
6. Cleanup: tmp files removed on failure; scheduled sweep removes tmp files older than a configurable age (value proposed in Slice 05).
7. Download: `GET /api/files/{id}` authorised per `PERMISSIONS.md`, streamed, `Content-Type: application/pdf`, `Content-Disposition` attachment/inline with sanitised name, `X-Content-Type-Options: nosniff`. Never served from `public/`.
Cloudflare: 20 MiB is below the documented 100 MB request limit; check zone Maximum Upload Size and test through the real hostname (deployment milestone 16). F-07 is resolved (S39-S41): Route Handlers have no documented built-in body limit; do NOT use `proxy.ts`/middleware for uploads because `proxyClientMaxBodySize` defaults to 10 MB and silently truncates. Server Actions are NOT used for file upload.

## 5. GitHub verification (summary; details Slice 05)
GitHub App (Contents read-only), push webhook with signature check and stored delivery IDs, idempotent processing, reconcile via the activity API, statuses per D-16, rules per D-26/D-27. Unavailable verification = Inconclusive, no penalty. Final state captured at closing; violation only for activity after `closes_at`.

## 6. Time
All instants stored UTC (`timestamptz`), compared server-side, displayed in Africa/Algiers. Locking is computed from `closes_at` on every write, not by a cron flag.

## 7. Scoring and rankings
Server-side validation of per-criterion maximums; total computed in the database layer, never trusted from the client; ranking computed on read, ties share a rank; visibility gated by the admin publication flag.

## 8. Observability and logs
Structured logs without team codes, passwords, tokens or file contents. Audit log for admin actions, code resets, imports, period changes, score changes, publication.

## 9. Configuration (environment secrets)
`DATABASE_URL`, `TEAM_CODE_HMAC_KEY` (backup required, F-03), `SESSION_SECRET`, GitHub App id/private key/webhook secret, `UPLOAD_DIR`, `TMP_MAX_AGE`. Never committed.
