# OpenScaler / Linux VM Deployment (Kodikos)

This runbook deploys the Kodikos Submission Platform on a Debian/Ubuntu Linux VM with systemd, using the existing Cloudflare Tunnel as the only public ingress.

It is intentionally conservative:

- **No real deployment is performed by this repo on your development machine.**
- The script never drops, resets, truncates, or recreates a database.
- The script never runs `prisma migrate reset`.
- The script never touches Cloudflare Tunnel config, credentials, DNS, or `cloudflared`.
- The script never overwrites unrelated systemd services.
- Existing `.env`, secrets, uploads, and admin accounts are preserved on reruns.

## What the installer does

`scripts/setup-openscaler.sh`:

1. Preflight checks: Debian/Ubuntu + systemd, repo layout, sudo, disk space, port `3000`, existing `.env`/service.
2. Installs missing prerequisites (apt): Git, curl, OpenSSL, PostgreSQL, PostgreSQL client utilities, Poppler (`pdfinfo`), iproute2. Installs Node.js 22 LTS only when the existing Node.js is missing/unsupported.
3. Ensures PostgreSQL is running and local-only (`127.0.0.1:5432`).
4. Creates/verifies production DB role/database only when missing:
   - DB: `kodikos_prod`
   - User: `kodikos_app`
   - Host: `127.0.0.1`
   - Port: `5432`
   It **refuses** `kodikos_dev` / `kodikos_test` and any other DB name.
5. Creates `.env` only when missing (mode `600`), or repairs missing keys without rotating existing secrets.
6. Uses persistent uploads outside the repo: `/var/lib/kodikos/uploads`.
7. Runs `npm ci --include=dev` (lockfile), `prisma generate`, `prisma migrate deploy`.
8. Builds (`npm run build`). If build fails, the existing `.next` build is restored and the service is not restarted.
9. Installs/enables `kodikos.service` (non-root user, binds `127.0.0.1:3000`).
10. Verifies health (`/api/health` returns `{"status":"ok","database":"up"}`).
11. Creates the first admin only if none exists, then prints the generated email/password once to the terminal.

## Files

- `scripts/setup-openscaler.sh` — main installer/updater.
- `scripts/bootstrap-admin.mjs` — secure initial-admin bootstrap helper (used by the installer).
- `docs/OPENSCALER_DEPLOYMENT.md` — this runbook.

## Account model

| Account | Responsibility |
|---|---|
| `root` (or a sudo-capable operator) | Runs the installer, installs packages, manages PostgreSQL/systemd, reads/writes deployment files |
| `kodikos` (Linux system user) | Dedicated non-login runtime account; runs `kodikos.service` and owns `/var/lib/kodikos/uploads` only |
| `kodikos_app` (PostgreSQL role) | Least-privilege database role used by the app |
| Kodikos admin (web account) | Application administrator created by the bootstrap helper |

The app is **never** run as root. `--app-user` controls the Linux runtime service account (default: `kodikos`), not a human SSH/deployment account.

## First install (exact commands)

On the OpenScaler VM (root is fine). Example when cloned as root:

```bash
# 1) Clone the repository
git clone https://github.com/MouadAllouche/submission.git /root/kodikos
cd /root/kodikos

# 2) Optional: inspect the plan without changing anything
chmod +x scripts/setup-openscaler.sh
./scripts/setup-openscaler.sh --dry-run

# 3) Real install
./scripts/setup-openscaler.sh
```

If the repository is cloned under `/root` (not readable by the `kodikos` runtime user), the installer keeps the original clone intact and syncs a deployable working copy to `/opt/kodikos/app` (canonical runtime path). Run future updates from the original clone; the installer will re-sync the canonical copy.

Useful options:

```bash
./scripts/setup-openscaler.sh --app-user kodikos          # runtime service account (default)
./scripts/setup-openscaler.sh --admin-email admin@your-domain.example
./scripts/setup-openscaler.sh --public-hostname kodikos.example.com
```

Notes:

- `--dry-run` is read-only: it does not install packages, write `.env`, touch PostgreSQL data, change systemd, or create an admin.
- Running as root is supported (recommended for VM provisioning). The app still runs as non-root `kodikos`.
- `--app-user` controls the Linux runtime service account (default `kodikos`), not a human SSH account.
- `--admin-email` defaults to `admin@kodikos.local` when omitted.
- `--public-hostname` is only used to print the HTTPS login URL; it does not change Cloudflare.

## Initial administrator credentials (one-time)

On a first install where no admin exists, the script creates one automatically after migrations and after the service is healthy.

The terminal will print a block like:

```text
============================================================
KODIKOS INITIAL ADMIN ACCOUNT CREATED
============================================================

Login URL:  https://<your-hostname>/mentor/login
Email:      <admin email>
Password:   <generated random password>

IMPORTANT: SAVE THESE CREDENTIALS NOW.
The plaintext password will not be stored or shown again.
Only its Argon2id hash exists in the database.
============================================================
```

Security behavior:

- Password is generated inside `scripts/bootstrap-admin.mjs` using a cryptographic RNG.
- Password is never passed as a CLI argument, never stored in `.env`, files, DB plaintext, or logs.
- It is printed only after the DB transaction commits and the row is verified.
- The DB stores only an Argon2id hash (same options as `src/lib/auth/password.ts`: `memoryCost=19456`, `timeCost=2`, `parallelism=1`).
- If an admin already exists, no duplicate is created and no password is reset. The existing password cannot be retrieved.

## Manual Cloudflare origin change (required)

The installer **does not** modify Cloudflare. After the install succeeds and local health is OK:

1. In Cloudflare Zero Trust / Tunnel configuration for your existing tunnel, set the public hostname service/origin to:
   - `http://127.0.0.1:3000`
2. Keep the existing tunnel ID, credentials, DNS record, and hostname.
3. Do not create a second tunnel.
4. Do not expose PostgreSQL or open inbound ports for the app.
5. Verify through Cloudflare:
   - `https://<your-existing-hostname>/api/health` returns `{"status":"ok","database":"up"}`
   - `https://<your-existing-hostname>/mentor/login` loads.

Important: production sessions use the `__Host-kodikos_session` cookie with `Secure=true`. Browser login works over HTTPS (Cloudflare). Plain `http://127.0.0.1:3000` is for local health checks on the VM; browsers will not keep the secure session cookie over plain HTTP.

## Service / health commands

```bash
sudo systemctl status kodikos --no-pager
sudo systemctl restart kodikos
sudo journalctl -u kodikos -n 200 --no-pager
sudo journalctl -u kodikos -f
curl -i http://127.0.0.1:3000/api/health
```

Expected health response:

```json
{"status":"ok","database":"up"}
```

## Safe update (exact commands)

```bash
cd /root/kodikos   # or your source clone path
git pull --ff-only origin main
./scripts/setup-openscaler.sh --update
```

Update mode:

- Requires an existing `.env` and existing Kodikos systemd unit.
- Preserves DB data, uploads, `.env`, secrets, admin accounts, and Cloudflare.
- Runs `npm ci`, `prisma generate`, `prisma migrate deploy` (pending migrations only), builds, restarts service.
- Never runs `git reset --hard`, never force-pulls, never deletes uploads.
- Never creates/resets admin accounts.
- If the build fails, the previous `.next` build is restored and the service is not restarted.

If the source clone is under `/root` and the active runtime copy is `/opt/kodikos/app`, this command pulls in the source clone and then re-syncs/builds/restarts the canonical runtime copy. The original clone is not deleted.

## Backups

Create a backup directory (the installer also uses `/var/backups/kodikos` for pre-migration dumps):

```bash
sudo install -d -m 0700 -o "$USER" -g "$USER" /var/backups/kodikos
```

### PostgreSQL backup

```bash
umask 077
pg_dump -h 127.0.0.1 -p 5432 -U kodikos_app -d kodikos_prod -Fc \
  -f /var/backups/kodikos/kodikos_prod-$(date +%Y%m%d-%H%M%S).dump
```

(You will be prompted for the DB password unless you use a secure local `.pgpass` owned by the deployment user with mode `600`.)

### Upload backup

```bash
sudo tar -C / -czf /var/backups/kodikos/uploads-$(date +%Y%m%d-%H%M%S).tar.gz var/lib/kodikos/uploads
sudo chmod 600 /var/backups/kodikos/uploads-*.tar.gz
```

## Restore (separate database, no in-place destructive reset)

Never restore over a live production DB without a deliberate, reviewed maintenance plan. Restore into a **separate** database first:

```bash
# As postgres admin (example)
sudo -u postgres createdb kodikos_restore OWNER kodikos_app
pg_restore -h 127.0.0.1 -p 5432 -U kodikos_app -d kodikos_restore --clean --if-exists --no-owner --no-privileges \
  /var/backups/kodikos/kodikos_prod-YYYYMMDD-HHMMSS.dump
```

Verify the restored DB, then switch `DATABASE_URL` deliberately during a maintenance window (and keep the old DB intact until verified).

### Restore uploads

```bash
sudo systemctl stop kodikos
sudo mkdir -p /var/lib/kodikos
sudo tar -C / -xzf /var/backups/kodikos/uploads-YYYYMMDD-HHMMSS.tar.gz
sudo chown -R <app-user>:<app-group> /var/lib/kodikos/uploads
sudo chmod 750 /var/lib/kodikos/uploads /var/lib/kodikos/uploads/tmp /var/lib/kodikos/uploads/files
sudo systemctl start kodikos
```

## Failure recovery

### Build failure

- The installer backs up the current `.next` before rebuilding (when the service is active).
- On build failure it restores the previous `.next` and does **not** restart the service.
- Fix the issue, then rerun:

```bash
./scripts/setup-openscaler.sh --update
```

### Migration failure

- The installer takes a pre-migration `pg_dump` when the DB already contains tables.
- On migration failure it stops safely, prints the backup path, and does **not** run `prisma migrate reset`.
- Do **not** run `prisma migrate reset`.
- Inspect:

```bash
cd /path/to/kodikos
npx prisma migrate status
sudo journalctl -u kodikos -n 200 --no-pager
```

- Restore to a separate DB from the backup if needed, fix the migration issue, then rerun `./scripts/setup-openscaler.sh --update`.

### Service fails to start

```bash
sudo systemctl status kodikos --no-pager
sudo journalctl -u kodikos -n 200 --no-pager
curl -i http://127.0.0.1:3000/api/health
```

Check `.env` permissions (`600`), `UPLOAD_DIR` ownership, PostgreSQL availability, and that port 3000 is owned by `kodikos.service`.

## Security notes

- `.env` contains secrets and is created with mode `600`. Never commit it.
- `TEAM_CODE_HMAC_KEY` and `SESSION_SECRET` are generated once and preserved on reruns.
- Team codes are never stored in plaintext (HMAC-SHA-256 digest only).
- The installer never prints secrets. The initial admin password is printed once on the terminal by design.
- PostgreSQL is bound to localhost only; the script refuses non-local listen addresses.
- The app binds to `127.0.0.1:3000` only; Cloudflare Tunnel is the public ingress.
- **Application-level login rate limiting is intentionally absent.** Before public exposure, configure Cloudflare edge rate limiting / WAF rules for:
  - `POST /login` (team login)
  - `POST /mentor/login` (staff login)
  - optionally `/api/*` sensitive routes
  Also enable Cloudflare bot protection and monitor auth logs.
- Do not import local `kodikos_dev`/`kodikos_test` data, real participant CSVs, local uploads, or local secrets into production.
- Import accepted teams later through the admin CSV-import UI.

## What this script deliberately does not do

- Does not create/modify Cloudflare Tunnel, DNS, credentials, or `cloudflared`.
- Does not open firewall ports.
- Does not install TLS certificates (Cloudflare handles public TLS).
- Does not reset passwords or create duplicate admins.
- Does not run destructive DB commands.
- Does not delete uploads or `.env`.
