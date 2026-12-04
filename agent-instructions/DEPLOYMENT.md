# DEPLOYMENT

Production deployment of the Kodikos Submission Platform on the OpenScaler VM behind the **existing** Cloudflare Tunnel (D-06, D-07). This document is the runbook; exact VM/OpenScaler specifics and the real tunnel hostname are supplied by the owner and verified at deployment time.

## 1. Topology
- Docker Compose with two services:
  - `app`: Next.js standalone build, listens on `0.0.0.0:3000` inside the container, published only on `127.0.0.1:3000` on the VM.
  - `db`: PostgreSQL, internal Docker network only, **never** published to the host or the internet.
- Persistent volumes: `pgdata` (database) and `uploads` (contains `tmp/` and `files/` on the same volume so rename is atomic).
- Existing Cloudflare Tunnel keeps its credentials/hostname; **only the service target** is set to `http://127.0.0.1:3000` (D-07).
- No queue, no microservices. Cleanup sweep and GitHub reconcile run in-process.

## 2. Versions and prerequisites
- Next.js `^16.5`, Prisma `^7.10.1` (same range for `prisma` and `@prisma/client`), Node LTS compatible with both (Next.js >= 20.9; Prisma 7 >= 20.19.0, recommended 22.x). Choose the current maintained Node 22 LTS image and record the exact tag.
- PostgreSQL image pinned to a specific major/minor tag; record the exact tag.
- Docker Engine + Compose v2 on the VM.
- Lockfile committed; builds reproducible. Do not deploy with floating `latest` tags for the database or base image.
- Next.js 16.5 + Prisma 7.10.1 have no official compatibility matrix: the first build must include the install + `prisma generate` + `next build` smoke test and stop on failure (D-36).

## 3. Environment (secrets, never committed)
Required:
- `DATABASE_URL` (internal `db` host)
- `TEAM_CODE_HMAC_KEY`
- `SESSION_SECRET`
- `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`
- `UPLOAD_DIR` (e.g. `/data/uploads`), `TMP_MAX_AGE`
- `NODE_ENV=production`, app port, and any public base URL for links.

Rules: use a `.env` file with restrictive permissions or a secret store; never bake secrets into images; never log them. `TEAM_CODE_HMAC_KEY` is backed up separately from the database (F-03).

## 4. Storage sizing (PROPOSED T-06)
- Live uploads worst case: 16 teams x 3 PDFs x 20 MiB = **960 MiB**.
- Add temp uploads (roughly one extra file per concurrent upload), PostgreSQL data, backups, Docker images, OS, and log growth.
- Baseline: **40 GiB minimum, 60 GiB recommended**. Verify the actual OpenScaler volume before go-live and monitor usage.
- `uploads/tmp` and `uploads/files` must be on the same volume/filesystem for atomic `rename`.

## 5. Cloudflare Tunnel and upload limit
- Keep the existing tunnel, hostname, and credentials; change only the ingress service target to `127.0.0.1:3000`.
- Cloudflare incoming request-body limit: Free/Pro 100 MB, Business 200 MB, Enterprise higher, adjustable via the zone's **Maximum Upload Size** (S16). A 20 MiB PDF is well under it.
- Verify the zone Maximum Upload Size is `>= 20,971,520 B` plus multipart/form overhead.
- **Do not** use `proxy.ts`/middleware for uploads: `experimental.proxyClientMaxBodySize` defaults to 10 MB and silently truncates. Uploads use a Route Handler on the Node runtime (F-07).
- Mandatory live check: upload one real **20 MiB** PDF through the public hostname and confirm no 413; then download it.

## 6. Build and release
1. Build the production image from the lockfile (multi-stage, non-root runtime).
2. Run migrations as a one-shot step (`prisma migrate deploy`) before starting the new app container; never use `migrate dev` in production.
3. Start/roll the `app` service; keep the previous image for rollback.
4. Healthcheck: HTTP 200 from a lightweight endpoint; `db` healthy before `app`.
5. Rollback: redeploy the previous image tag; if a migration is not backward-compatible, restore from the pre-release backup per section 9.

## 7. First deploy checklist
- [ ] VM volume verified (T-06) and `uploads` mounted persistently.
- [ ] Secrets present with correct permissions; HMAC key backed up separately.
- [ ] Compose starts `db` healthy, then `app`.
- [ ] `prisma migrate deploy` succeeds on a clean DB.
- [ ] App reachable at `127.0.0.1:3000` only; `db` not published.
- [ ] Tunnel target changed to `127.0.0.1:3000`; hostname serves the app over HTTPS.
- [ ] 20 MiB PDF upload through the public hostname returns no 413.
- [ ] Admin can configure + activate the period; submissions disabled before activation.
- [ ] Backup job runs; restore tested (section 9).
- [ ] Logs contain no secrets/codes.

## 8. Operations
- Structured logs without secrets; ship or rotate logs to avoid disk growth.
- Healthchecks and restart policy for both services.
- Monitor disk usage, failed logins, upload errors, webhook signature failures, GitHub API errors.
- Temp sweep configured via `TMP_MAX_AGE` (T-05).
- Keep only the current and previous app images to bound disk use.

## 9. Backup, restore, rollback
- **Back up separately:** (a) PostgreSQL dump, (b) `uploads` volume (or its `files/` and state), (c) secrets — especially `TEAM_CODE_HMAC_KEY` — in a distinct secure location.
- Encrypt backups at rest; restrict access; verify integrity.
- Restore procedure: stop app -> restore DB -> restore uploads to the same volume/layout -> ensure secrets (including HMAC key) are in place -> start app -> verify a known team-code login and a known file download.
- A DB-only restore without the matching HMAC key cannot authenticate teams; treat the key as part of the recovery set but never store it inside the DB dump.
- Rollback: previous image tag + documented migration compatibility; if needed, restore the pre-release backup.
- Test restore and rollback before go-live and record the result in `PROGRESS.md`.

## 10. Security hardening at deploy
- App bound to `127.0.0.1:3000`; DB internal only; no Docker socket in app.
- Non-root container user, read-only filesystem where practical, writable only the uploads volume.
- HTTPS via Cloudflare; security headers set by the app.
- Least-privilege GitHub App (Contents:read + Metadata:read) registered before teams install it.
- Secrets never in images, Compose files committed to git, logs, or database dumps.

## 11. Explicitly open / verify at deployment
- Exact OpenScaler VM access method, region, and provisioned disk.
- Exact Node LTS and PostgreSQL image tags to pin.
- Real tunnel hostname and zone Maximum Upload Size.
- HMAC key backup location and rotation execution.
- Behaviour of the real 20 MiB upload and of GitHub App installation/webhooks.
