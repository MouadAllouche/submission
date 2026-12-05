#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Kodikos Submission Platform — OpenScaler native systemd deployment
#
# Installs and runs Kodikos on 127.0.0.1:3000 behind the existing Cloudflare
# Tunnel. This script does NOT modify Cloudflare, cloudflared, DNS, or any
# unrelated service.
#
# Safety properties:
#   * never drops/recreates/resets a database
#   * never runs `prisma migrate reset`
#   * preserves .env, secrets, uploads, admins, and unrelated units
#   * --dry-run performs read-only checks and prints the plan
#   * --update updates an existing installation without touching admin users
# ---------------------------------------------------------------------------
set -Eeuo pipefail
IFS=$'\n\t'

SCRIPT_NAME="$(basename -- "${BASH_SOURCE[0]}")"
readonly SCRIPT_NAME
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
readonly SCRIPT_DIR
SOURCE_REPO_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd -P)"
readonly SOURCE_REPO_DIR
REPO_DIR="$SOURCE_REPO_DIR"

readonly SERVICE_NAME="kodikos.service"
readonly SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}"
readonly APP_HOST="127.0.0.1"
readonly APP_PORT="3000"
readonly DB_NAME="kodikos_prod"
readonly DB_USER="kodikos_app"
readonly DB_HOST="127.0.0.1"
readonly DB_PORT="5432"
readonly UPLOAD_DIR_DEFAULT="/var/lib/kodikos/uploads"
readonly BACKUP_DIR_DEFAULT="/var/backups/kodikos"
readonly CANONICAL_APP_DIR="/opt/kodikos/app"
readonly DEFAULT_RUNTIME_USER="kodikos"
readonly OS_RELEASE_FILE="${KODIKOS_OS_RELEASE_FILE:-/etc/os-release}"
readonly MIN_FREE_KIB=$((5 * 1024 * 1024))
readonly RECOMMENDED_FREE_KIB=$((40 * 1024 * 1024))

DRY_RUN=0
UPDATE_MODE=0
APP_USER_ARG=""
ADMIN_EMAIL_ARG=""
PUBLIC_HOSTNAME_ARG=""
APP_USER=""
APP_GROUP=""
APP_HOME=""
APP_PATH=""
OPERATOR_USER=""
APP_DIR="$SOURCE_REPO_DIR"
ENV_FILE=""
SERVICE_EXISTS=0
SERVICE_IS_OURS=0
ENV_EXISTS=0
ENV_BACKED_UP=0
ENV_BACKUP_PATH=""
ENV_MODIFIED=0
DB_PASSWORD=""
DB_PASSWORD_CHANGED=0
DB_URL_PROTO=""
DB_URL_USER=""
DB_URL_PASS=""
DB_URL_HOST=""
DB_URL_PORT=""
DB_URL_NAME=""
DB_AUTH_ERR=""
DB_BACKUP_PATH=""
HEALTH_BODY=""
NEXT_BACKUP_PATH=""
NODE_BIN=""
NPM_BIN=""
NPM_CLI_JS=""
NEXT_CLI=""
UPLOAD_DIR=""
BACKUP_DIR=""
GIT_BRANCH=""
GIT_COMMIT=""
GIT_SUBJECT=""
TMP_FILES=()
BLOCKERS=()

if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
  C_RESET=$'\033[0m'
  C_BOLD=$'\033[1m'
  C_RED=$'\033[31m'
  C_GREEN=$'\033[32m'
  C_YELLOW=$'\033[33m'
  C_BLUE=$'\033[34m'
else
  C_RESET=""
  C_BOLD=""
  C_RED=""
  C_GREEN=""
  C_YELLOW=""
  C_BLUE=""
fi

cleanup() {
  local f
  for f in "${TMP_FILES[@]:-}"; do
    [[ -n "$f" ]] && rm -f -- "$f" 2>/dev/null || true
  done
}
trap cleanup EXIT

log()  { printf '%s[kodikos]%s %s\n' "$C_BLUE" "$C_RESET" "$*"; }
warn() { printf '%s[kodikos] WARNING:%s %s\n' "$C_YELLOW" "$C_RESET" "$*" >&2; }
err()  { printf '%s[kodikos] ERROR:%s %s\n' "$C_RED" "$C_RESET" "$*" >&2; }
ok()   { printf '%s[kodikos] OK:%s %s\n' "$C_GREEN" "$C_RESET" "$*"; }
section() { printf '\n%s==> %s%s\n' "$C_BOLD" "$*" "$C_RESET"; }
die()  { err "$*"; exit 1; }

blocker() {
  if (( DRY_RUN )); then
    BLOCKERS+=("$*")
    warn "BLOCKER (would stop a real run): $*"
  else
    die "$*"
  fi
}

have() { command -v "$1" >/dev/null 2>&1; }

run_root() {
  if (( EUID == 0 )); then
    "$@"
  else
    sudo -- "$@"
  fi
}

run_as_postgres() {
  if (( EUID == 0 )); then
    runuser -u postgres -- "$@"
  else
    sudo -u postgres -- "$@"
  fi
}

run_as_runtime() {
  if (( EUID == 0 )); then
    runuser -u "$APP_USER" -- env HOME="$APP_HOME" PATH="$APP_PATH" "$@"
  else
    sudo -u "$APP_USER" -- env HOME="$APP_HOME" PATH="$APP_PATH" "$@"
  fi
}

run_as_operator() {
  if (( EUID == 0 )); then
    "$@"
  elif [[ "$(id -un)" == "$OPERATOR_USER" ]]; then
    "$@"
  else
    sudo -u "$OPERATOR_USER" -- "$@"
  fi
}

run_as_operator_in_repo() {
  ( cd -- "$REPO_DIR" && run_as_operator "$@" )
}

run_as_runtime_in_repo() {
  ( cd -- "$REPO_DIR" && run_as_runtime "$@" )
}

mktemp_file() {
  local f
  f="$(mktemp "${TMPDIR:-/tmp}/kodikos-deploy.XXXXXX")"
  TMP_FILES+=("$f")
  printf '%s' "$f"
}

usage() {
  cat <<EOF
${C_BOLD}Kodikos Submission Platform — OpenScaler deployment${C_RESET}

Usage:
  ./${SCRIPT_NAME} [options]

Options:
  --dry-run                  Read-only checks and planned operations. Does not
                             install packages, write .env, touch PostgreSQL, or
                             change systemd.
  --update                   Update an existing Kodikos installation: install
                             dependencies, generate Prisma Client, apply pending
                             migrations, rebuild, restart. Never creates an admin.
  --app-user USER            Linux RUNTIME service account for the Next.js
                             process and upload ownership. Default: ${DEFAULT_RUNTIME_USER}.
                             This is NOT a human/operator account. The script may
                             be run as root (recommended on a fresh VM) or as a
                             sudo-capable operator; system tasks run as the
                             operator, while the app runs as this non-root user.
  --admin-email EMAIL        Initial admin email when no admin exists.
                             Default prompt value: admin@kodikos.local
  --public-hostname HOST     Existing Cloudflare hostname used only to display
                             the correct HTTPS login URL. Nothing is changed.
  -h, --help                 Show this help.
  --version                  Show script version and current commit.

Examples:
  # As root on the VM (recommended):
  chmod +x scripts/setup-openscaler.sh
  ./scripts/setup-openscaler.sh --dry-run
  ./scripts/setup-openscaler.sh
  ./scripts/setup-openscaler.sh --update

  # As a non-root sudo-capable operator:
  sudo ./scripts/setup-openscaler.sh

Safety:
  * The script refuses kodikos_dev, kodikos_test, and any non-kodikos_prod DB.
  * It never kills the process using port ${APP_PORT}; free it manually first.
  * It never changes Cloudflare Tunnel configuration, credentials, DNS, or
    cloudflared. Point the existing tunnel origin to http://127.0.0.1:${APP_PORT}
    yourself only after a successful install.
  * The initial admin password is generated inside the bootstrap helper, shown
    once on the terminal after the account is committed, and never written to a
    file, .env, log, or database (only its Argon2id hash is stored).
  * Application-level login rate limiting is intentionally absent. Configure
    Cloudflare edge rate limiting/WAF before exposing login pages publicly.
EOF
}

parse_args() {
  while (( $# > 0 )); do
    case "$1" in
      --dry-run) DRY_RUN=1 ;;
      --update) UPDATE_MODE=1 ;;
      --app-user)
        [[ $# -ge 2 ]] || die "--app-user requires a value"
        APP_USER_ARG="$2"; shift ;;
      --admin-email)
        [[ $# -ge 2 ]] || die "--admin-email requires a value"
        ADMIN_EMAIL_ARG="$2"; shift ;;
      --public-hostname)
        [[ $# -ge 2 ]] || die "--public-hostname requires a value"
        PUBLIC_HOSTNAME_ARG="$2"; shift ;;
      -h|--help) usage; exit 0 ;;
      --version)
        printf 'setup-openscaler.sh 0.1.0\n'
        if git -C "$REPO_DIR" rev-parse --git-dir >/dev/null 2>&1; then
          printf 'commit: %s\n' "$(git -C "$REPO_DIR" rev-parse --short HEAD 2>/dev/null || echo unknown)"
        fi
        exit 0 ;;
      *) die "Unknown option: $1 (use --help)" ;;
    esac
    shift
  done
}

read_os_release() {
  [[ -r "$OS_RELEASE_FILE" ]] || die "Cannot read $OS_RELEASE_FILE; cannot detect the operating system."
  # shellcheck disable=SC1090
  set -a
  # shellcheck source=/dev/null
  . "$OS_RELEASE_FILE"
  set +a
  OS_ID="${ID:-unknown}"
  OS_LIKE="${ID_LIKE:-}"
  OS_PRETTY="${PRETTY_NAME:-$OS_ID}"
}

detect_os() {
  section "Operating system and service manager"
  read_os_release
  log "Detected: ${OS_PRETTY} (ID=${OS_ID}, ID_LIKE=${OS_LIKE:-none})"

  local supported=0
  case "$OS_ID" in
    debian|ubuntu) supported=1 ;;
  esac
  if [[ "$OS_LIKE" == *debian* || "$OS_LIKE" == *ubuntu* ]]; then
    supported=1
  fi
  (( supported == 1 )) || die "Unsupported operating system: ${OS_PRETTY}. Supported: Debian/Ubuntu-based systems with systemd and apt."

  have apt-get || die "apt-get is required but was not found."
  [[ -d /run/systemd/system ]] || die "systemd is not running as PID 1. This installer requires systemd."
  have systemctl || die "systemctl is required but was not found."
  ok "Debian/Ubuntu + systemd detected."
}

detect_repo() {
  section "Repository checks"
  [[ -f "$REPO_DIR/package.json" ]] || die "package.json not found in $REPO_DIR. Run the script from the Kodikos repository."
  have git || die "git is required but was not found."
  git -C "$REPO_DIR" rev-parse --git-dir >/dev/null 2>&1 || die "$REPO_DIR is not a Git repository. Clone the Kodikos repository and run the script from its root."

  local top
  top="$(git -C "$REPO_DIR" rev-parse --show-toplevel 2>/dev/null || true)"
  [[ "$(cd -- "$top" && pwd -P)" == "$REPO_DIR" ]] || die "Run the script from the repository root ($REPO_DIR)."

  local required=(
    package.json
    package-lock.json
    prisma/schema.prisma
    prisma.config.ts
    next.config.ts
    .env.example
    src/app/api/health/route.ts
    scripts/bootstrap-admin.mjs
  )
  local f
  for f in "${required[@]}"; do
    [[ -e "$REPO_DIR/$f" ]] || die "Required project file is missing: $f"
  done

  GIT_BRANCH="$(git -C "$REPO_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)"
  GIT_COMMIT="$(git -C "$REPO_DIR" rev-parse --short HEAD 2>/dev/null || echo unknown)"
  GIT_SUBJECT="$(git -C "$REPO_DIR" log -1 --format=%s 2>/dev/null || echo unknown)"
  log "Branch: ${GIT_BRANCH}"
  log "Commit: ${GIT_COMMIT} — ${GIT_SUBJECT}"

  if [[ -n "$(git -C "$REPO_DIR" status --porcelain 2>/dev/null | head -n 1)" ]]; then
    warn "The working tree has uncommitted changes. They will be used as-is; the script never runs git reset or force-pull."
  fi
  ok "Repository layout verified."
}

resolve_users() {
  section "Operator and runtime users"

  if (( EUID == 0 )); then
    OPERATOR_USER="root"
    log "Operator: root (system administration / install / updates)."
  else
    OPERATOR_USER="$(id -un)"
    log "Operator: ${OPERATOR_USER} (sudo will be used for system changes)."
  fi

  APP_USER="${APP_USER_ARG:-$DEFAULT_RUNTIME_USER}"
  [[ "$APP_USER" != "root" ]] || die "The runtime service account must not be root. Use the default '${DEFAULT_RUNTIME_USER}' or another non-root system user."

  if id -u "$APP_USER" >/dev/null 2>&1; then
    APP_GROUP="$(id -gn "$APP_USER")"
    APP_HOME="$(getent passwd "$APP_USER" | cut -d: -f6)"
    [[ -n "$APP_HOME" ]] || APP_HOME="/var/lib/kodikos"
    log "Runtime service account exists: ${APP_USER}:${APP_GROUP}"
  else
    if (( DRY_RUN )); then
      log "[dry-run] Would create system runtime account '${APP_USER}' (no login shell, no sudo)."
      APP_GROUP="$APP_USER"
      APP_HOME="/var/lib/kodikos"
    else
      log "Creating system runtime account '${APP_USER}' (no login shell, no sudo)..."
      run_root useradd --system --home-dir /var/lib/kodikos --create-home --shell /usr/sbin/nologin --user-group "$APP_USER"
      APP_GROUP="$(id -gn "$APP_USER")"
      APP_HOME="$(getent passwd "$APP_USER" | cut -d: -f6)"
      [[ -n "$APP_HOME" ]] || APP_HOME="/var/lib/kodikos"
      ok "Created runtime account: ${APP_USER}:${APP_GROUP}"
    fi
  fi

  # Safety: never run the application as root.
  if [[ "$APP_USER" == "root" ]]; then
    die "Refusing to run the application as root."
  fi
  if id -u "$APP_USER" >/dev/null 2>&1; then
    local app_uid
    app_uid="$(id -u "$APP_USER")"
    (( app_uid != 0 )) || die "Runtime account ${APP_USER} has UID 0; refusing to use it."
  fi

  APP_PATH="$(dirname -- "$(command -v node 2>/dev/null || echo /usr/bin/node)"):/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
  ok "Runtime service account: ${APP_USER}:${APP_GROUP} (application will run as this user, never root)."
}

ensure_app_dir_access() {
  section "Application directory"

  # Default: run from the repository where the script lives.
  APP_DIR="$REPO_DIR"
  ENV_FILE="${KODIKOS_ENV_FILE:-$APP_DIR/.env}"

  # If the runtime user cannot traverse/read the source (common when cloned under /root),
  # deploy a working copy to the canonical path. The original clone is never deleted.
  local needs_copy=0
  if id -u "$APP_USER" >/dev/null 2>&1; then
    if ! run_as_runtime test -r "$REPO_DIR/package.json" >/dev/null 2>&1; then
      needs_copy=1
    fi
  elif [[ "$REPO_DIR" == /root/* && "$APP_USER" != "root" ]]; then
    # Dry-run before user creation: /root is normally mode 700, so runtime user won't be able to read it.
    needs_copy=1
  fi

  if (( needs_copy == 1 )); then
    if [[ "$REPO_DIR" == "$CANONICAL_APP_DIR" ]]; then
      if (( DRY_RUN )); then
        warn "Runtime user ${APP_USER} cannot read ${REPO_DIR}. A real run would fix ownership/permissions for runtime readability (without making it world-writable)."
      else
        die "Runtime user ${APP_USER} cannot read ${REPO_DIR}. Fix ownership/permissions and rerun."
      fi
    fi

    log "Runtime user '${APP_USER}' cannot read the source repo at ${REPO_DIR}."
    log "The original repository will NOT be deleted or modified."
    log "A deployable working copy will be used at: ${CANONICAL_APP_DIR}"

    if (( DRY_RUN )); then
      log "[dry-run] Would sync ${REPO_DIR} -> ${CANONICAL_APP_DIR} (excluding node_modules/.next; preserving any existing target .env), preserving the original clone."
      APP_DIR="$CANONICAL_APP_DIR"
      ENV_FILE="${KODIKOS_ENV_FILE:-$APP_DIR/.env}"
    else
      run_root install -d -m 0755 "$(dirname -- "$CANONICAL_APP_DIR")"
      run_root install -d -m 0755 "$CANONICAL_APP_DIR"
      if have rsync; then
        run_root rsync -a --delete \
          --exclude '.git/' \
          --exclude 'node_modules/' \
          --exclude '.next/' \
          --exclude '.env' \
          --exclude '.env.*' \
          --exclude 'uploads/' \
          "$REPO_DIR/" "$CANONICAL_APP_DIR/"
      else
        warn "rsync not found; using cp -a fallback (slower)."
        # Preserve existing target .env/uploads; do not touch source.
        local target_env_backup=""
        if [[ -f "$CANONICAL_APP_DIR/.env" ]]; then
          target_env_backup="$(mktemp_file)"
          run_root cp -p -- "$CANONICAL_APP_DIR/.env" "$target_env_backup"
        fi
        run_root cp -a "$REPO_DIR/." "$CANONICAL_APP_DIR/"
        run_root rm -rf "$CANONICAL_APP_DIR/node_modules" "$CANONICAL_APP_DIR/.next" "$CANONICAL_APP_DIR/.git"
        if [[ -n "$target_env_backup" && -f "$target_env_backup" ]]; then
          run_root install -m 0600 -o "$APP_USER" -g "$APP_GROUP" "$target_env_backup" "$CANONICAL_APP_DIR/.env"
        fi
      fi
      # If target has no .env but source does, copy it once (preserve secrets).
      if [[ ! -e "$CANONICAL_APP_DIR/.env" && -f "$REPO_DIR/.env" && ! -L "$REPO_DIR/.env" ]]; then
        run_root install -m 0600 -o "$APP_USER" -g "$APP_GROUP" "$REPO_DIR/.env" "$CANONICAL_APP_DIR/.env"
        log "Copied existing .env to ${CANONICAL_APP_DIR}/.env (mode 600)."
      fi
      # Keep source code operator-owned/readable; runtime gets read+traverse.
      run_root chown -R "$OPERATOR_USER":"$OPERATOR_USER" "$CANONICAL_APP_DIR" 2>/dev/null || true
      run_root chmod -R u=rwX,go=rX "$CANONICAL_APP_DIR"
      # Re-apply strict .env permissions if present.
      if [[ -f "$CANONICAL_APP_DIR/.env" ]]; then
        run_root chown "$APP_USER":"$APP_GROUP" "$CANONICAL_APP_DIR/.env"
        run_root chmod 600 "$CANONICAL_APP_DIR/.env"
      fi
      APP_DIR="$CANONICAL_APP_DIR"
      ENV_FILE="${KODIKOS_ENV_FILE:-$APP_DIR/.env}"
      ok "Synced deployment copy to ${CANONICAL_APP_DIR} (original repo preserved at ${REPO_DIR})."
    fi
  else
    # Ensure operator can manage it; runtime readability is already OK.
    if (( EUID == 0 )) && [[ "$REPO_DIR" != "$CANONICAL_APP_DIR" ]]; then
      log "Using repository directory in place: ${REPO_DIR}"
    fi
  fi

  # From this point on, REPO_DIR is the active app dir.
  REPO_DIR="$APP_DIR"
  # Keep a convenience read-only style var name used elsewhere.
  log "Active application directory: ${REPO_DIR}"
  log "Active environment file: ${ENV_FILE}"
}

check_privileges() {
  section "Privilege and disk checks"
  if (( EUID != 0 )); then
    have sudo || die "sudo is required when not running as root."
    if (( ! DRY_RUN )); then
      sudo -v || die "sudo authentication failed."
    fi
    log "sudo is available (authentication cached for this run)."
  else
    log "Running as root; system commands will be executed directly."
  fi

  local free_kib var_free_kib
  free_kib="$(df -Pk "$REPO_DIR" | awk 'NR==2 {print $4}')"
  [[ "$free_kib" =~ ^[0-9]+$ ]] || die "Could not determine free disk space for $REPO_DIR."
  if (( free_kib < MIN_FREE_KIB )); then
    die "Not enough free disk space at $REPO_DIR: $((free_kib / 1024)) MiB available, at least $((MIN_FREE_KIB / 1024)) MiB required."
  fi
  if (( free_kib < RECOMMENDED_FREE_KIB )); then
    warn "Only $((free_kib / 1024)) MiB free at $REPO_DIR; 40 GiB is recommended for uploads, builds, DB, and backups."
  else
    log "Free space at repository: $((free_kib / 1024)) MiB."
  fi

  var_free_kib="$(df -Pk /var | awk 'NR==2 {print $4}')"
  if [[ "$var_free_kib" =~ ^[0-9]+$ ]] && (( var_free_kib < MIN_FREE_KIB )); then
    die "Not enough free disk space under /var for uploads/backups: $((var_free_kib / 1024)) MiB available."
  fi
  ok "Disk space checks passed."
}

# Extract simple URL components without decoding. Used before Node is installed.
extract_db_name() {
  local url="$1" rest path
  rest="${url#*://}"
  if [[ "$rest" == */* ]]; then path="${rest#*/}"; else path=""; fi
  path="${path%%\?*}"
  printf '%s' "$path"
}

extract_db_user() {
  local url="$1" rest authority userinfo
  rest="${url#*://}"
  authority="${rest%%/*}"
  if [[ "$authority" == *"@"* ]]; then
    userinfo="${authority%@*}"
  else
    userinfo="$authority"
  fi
  printf '%s' "${userinfo%%:*}"
}

extract_db_host() {
  local url="$1" rest authority hostport
  rest="${url#*://}"
  authority="${rest%%/*}"
  if [[ "$authority" == *"@"* ]]; then hostport="${authority##*@}"; else hostport="$authority"; fi
  if [[ "$hostport" == \[*\]* ]]; then
    printf '%s' "${hostport%%]*}]"
  else
    printf '%s' "${hostport%%:*}"
  fi
}

extract_db_port() {
  local url="$1" rest authority hostport
  rest="${url#*://}"
  authority="${rest%%/*}"
  if [[ "$authority" == *"@"* ]]; then hostport="${authority##*@}"; else hostport="$authority"; fi
  if [[ "$hostport" == \[*\]* ]]; then
    local after="${hostport#*]}"
    if [[ "$after" == :* ]]; then printf '%s' "${after#:}"; else printf '5432'; fi
  elif [[ "$hostport" == *:* ]]; then
    printf '%s' "${hostport##*:}"
  else
    printf '5432'
  fi
}

url_encode_node() {
  printf '%s' "$1" | "$NODE_BIN" -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>process.stdout.write(encodeURIComponent(s)));'
}

parse_db_url_node() {
  local url="$1" encoded
  encoded="$(DATABASE_URL="$url" "$NODE_BIN" -e '
    const u = new URL(process.env.DATABASE_URL);
    const fields = [u.protocol, u.username, u.password, u.hostname, u.port || "5432", u.pathname.replace(/^\//, "")];
    process.stdout.write(fields.map((v) => Buffer.from(decodeURIComponent(v)).toString("base64")).join("\n"));
  ')" || return 1
  DB_URL_PROTO="$(printf '%s' "$encoded" | sed -n '1p' | base64 -d)"
  DB_URL_USER="$(printf '%s' "$encoded" | sed -n '2p' | base64 -d)"
  DB_URL_PASS="$(printf '%s' "$encoded" | sed -n '3p' | base64 -d)"
  DB_URL_HOST="$(printf '%s' "$encoded" | sed -n '4p' | base64 -d)"
  DB_URL_PORT="$(printf '%s' "$encoded" | sed -n '5p' | base64 -d)"
  DB_URL_NAME="$(printf '%s' "$encoded" | sed -n '6p' | base64 -d)"
}

validate_db_url_components() {
  local proto="$1" user="$2" host="$3" port="$4" name="$5"
  case "$proto" in postgres:|postgresql:) ;; *) blocker "DATABASE_URL must use postgres:// or postgresql://." ; return 0 ;; esac
  [[ "$name" == "$DB_NAME" ]] || { blocker "Production database must be exactly ${DB_NAME} (found '${name}'). Refusing kodikos_dev, kodikos_test, or any other database."; return 0; }
  [[ "$user" == "$DB_USER" ]] || { blocker "Production database user must be exactly ${DB_USER} (found '${user}')."; return 0; }
  case "$host" in 127.0.0.1|localhost) ;; *) blocker "Production database host must be ${DB_HOST} or localhost (found '${host}')."; return 0 ;; esac
  [[ "$port" == "$DB_PORT" || -z "$port" ]] || { blocker "Production database port must be ${DB_PORT} (found '${port}')."; return 0; }
}

validate_existing_env() {
  section "Existing environment file"
  ENV_EXISTS=0
  ENV_MODIFIED=0
  if [[ -e "$ENV_FILE" || -L "$ENV_FILE" ]]; then
    ENV_EXISTS=1
    [[ -L "$ENV_FILE" ]] && die "$ENV_FILE is a symbolic link. Refusing to use a symlinked secrets file."
    [[ -f "$ENV_FILE" ]] || die "$ENV_FILE exists but is not a regular file."

    local mode
    mode="$(stat -c '%a' "$ENV_FILE" 2>/dev/null || echo '')"
    [[ "$mode" == "600" ]] || warn "Environment file permissions are ${mode:-unknown}; they will be set to 600."

    if (( EUID == 0 )); then
      local owner
      owner="$(stat -c '%U' "$ENV_FILE" 2>/dev/null || echo unknown)"
      [[ "$owner" == "$APP_USER" ]] || warn "Environment file is owned by ${owner}; it will be chowned to ${APP_USER}:${APP_GROUP}."
    fi

    local db_url=""
    if db_url="$(env_get DATABASE_URL "$ENV_FILE" 2>/dev/null)"; then
      if [[ -n "$db_url" ]]; then
        local name user host port
        name="$(extract_db_name "$db_url")"
        user="$(extract_db_user "$db_url")"
        host="$(extract_db_host "$db_url")"
        port="$(extract_db_port "$db_url")"
        log "Existing DATABASE_URL target: ${user}@${host}:${port}/${name} (password not displayed)"
        validate_db_url_components "postgresql:" "$user" "$host" "$port" "$name"
      else
        warn "DATABASE_URL exists but is empty; it will be filled safely."
        ENV_MODIFIED=1
      fi
    else
      warn "DATABASE_URL is missing; it will be added safely."
      ENV_MODIFIED=1
    fi

    local upload=""
    if upload="$(env_get UPLOAD_DIR "$ENV_FILE" 2>/dev/null)" && [[ -n "$upload" ]]; then
      validate_upload_dir "$upload"
    else
      warn "UPLOAD_DIR is missing; it will be added as ${UPLOAD_DIR_DEFAULT}."
      ENV_MODIFIED=1
    fi

    local keys=(TEAM_CODE_HMAC_KEY SESSION_SECRET GITHUB_APP_ID GITHUB_APP_PRIVATE_KEY GITHUB_WEBHOOK_SECRET GITHUB_APP_SLUG TMP_MAX_AGE)
    local k
    for k in "${keys[@]}"; do
      if ! env_has "$k" "$ENV_FILE"; then
        warn "$k is missing and will be added without changing existing values."
        ENV_MODIFIED=1
      fi
    done
  else
    log "No .env found; a new production .env will be created with mode 600."
    ENV_MODIFIED=1
  fi
}

validate_upload_dir() {
  local dir="$1"
  [[ "$dir" == /* ]] || blocker "UPLOAD_DIR must be an absolute path outside the repository (found '${dir}')."
  local resolved repo_resolved
  resolved="$(realpath -m -- "$dir")"
  repo_resolved="$(realpath -m -- "$REPO_DIR")"
  if [[ "$resolved" == "$repo_resolved" || "$resolved" == "$repo_resolved/"* ]]; then
    blocker "UPLOAD_DIR must be outside the repository so redeploys cannot delete uploads (found '${dir}')."
  fi
  case "$resolved" in /|/bin|/boot|/dev|/etc|/lib|/lib64|/proc|/run|/sbin|/sys|/usr) blocker "UPLOAD_DIR is not a safe location: ${resolved}" ;; esac
}

port_in_use() {
  local output
  if have ss; then
    output="$(ss -ltnp 2>/dev/null | awk -v p=":${APP_PORT}" '$4 ~ p"$" {print}')"
  elif have lsof; then
    output="$(lsof -nP -iTCP:"${APP_PORT}" -sTCP:LISTEN 2>/dev/null || true)"
  elif have netstat; then
    output="$(netstat -ltnp 2>/dev/null | awk -v p=":${APP_PORT}" '$4 ~ p"$" {print}')"
  else
    warn "Neither ss, lsof, nor netstat is available; skipping the port ${APP_PORT} listener check."
    return 1
  fi
  [[ -n "$output" ]] || return 1

  local service_pid=""
  if have systemctl; then
    service_pid="$(systemctl show -p MainPID --value "$SERVICE_NAME" 2>/dev/null || true)"
  fi

  local pid ours=0 line
  while read -r line; do
    [[ -n "$line" ]] || continue
    log "Port ${APP_PORT} listener: $line"
    pid="$(printf '%s' "$line" | sed -n 's/.*pid=\([0-9][0-9]*\).*/\1/p' | head -n1)"
    if [[ -n "$pid" && -n "$service_pid" && "$pid" == "$service_pid" && "$service_pid" != "0" ]]; then
      ours=1
    fi
  done <<< "$output"

  if (( ours == 1 )); then
    log "Port ${APP_PORT} is owned by the existing Kodikos service; it will be restarted safely."
    return 0
  fi

  blocker "Port ${APP_PORT} is already in use by another process. This script will NOT kill it. Inspect with 'sudo ss -ltnp \"sport = :${APP_PORT}\"' and 'sudo ps -fp PID', stop/disable the previous application, then rerun. If it is the old app, for example: 'sudo systemctl stop <old-service>' and 'sudo systemctl disable <old-service>'."
  return 0
}

preflight() {
  detect_os
  detect_repo
  resolve_users
  ensure_app_dir_access
  check_privileges

  section "Installation state"
  if [[ -e "$SERVICE_FILE" ]]; then
    SERVICE_EXISTS=1
    [[ -L "$SERVICE_FILE" ]] && die "$SERVICE_FILE is a symbolic link. Refusing to replace an unrelated or unsafe unit."
    if grep -qi 'kodikos' "$SERVICE_FILE" 2>/dev/null; then
      SERVICE_IS_OURS=1
      log "Existing Kodikos systemd unit detected: $SERVICE_FILE (a timestamped backup will be made)."
    else
      die "$SERVICE_FILE exists but does not look like a Kodikos unit. Refusing to overwrite an unrelated service."
    fi
  else
    log "No existing ${SERVICE_NAME} unit."
  fi

  if [[ -e "$ENV_FILE" ]]; then
    log "Existing environment file detected: $ENV_FILE"
  else
    log "No existing environment file."
  fi

  if (( UPDATE_MODE )); then
    [[ -e "$ENV_FILE" ]] || die "--update requires an existing installation (.env not found). Run without --update to install/repair."
    (( SERVICE_EXISTS == 1 && SERVICE_IS_OURS == 1 )) || die "--update requires an existing Kodikos systemd unit. Run without --update to install/repair."
    log "Update mode: existing installation detected."
  fi

  validate_existing_env
  if (( ENV_EXISTS )); then
    # Ensure secrets are never silently rotated in update mode.
    if (( UPDATE_MODE )); then
      local k
      for k in TEAM_CODE_HMAC_KEY SESSION_SECRET; do
        if ! env_has "$k" "$ENV_FILE" || [[ -z "$(env_get "$k" "$ENV_FILE" 2>/dev/null)" ]]; then
          die "--update will not invent a missing $k. Restore it or run without --update to generate only the missing secret."
        fi
      done
    fi
  fi

  if have ss || have lsof || have netstat; then
    port_in_use || true
  else
    warn "No port inspection tool found; install iproute2 during prerequisites."
  fi

  if have psql; then
    log "PostgreSQL client: $(psql --version 2>/dev/null | head -n1)"
  else
    log "PostgreSQL client not installed yet; it will be installed."
  fi
  if have pdfinfo; then
    log "PDF validator: $(pdfinfo -v 2>&1 | head -n1)"
  else
    log "Poppler pdfinfo not installed yet; it will be installed."
  fi
}

env_has() {
  local key="$1" file="$2"
  [[ -f "$file" ]] || return 1
  grep -qE "^[[:space:]]*${key}=" "$file" 2>/dev/null
}

env_get() {
  local key="$1" file="$2" raw
  [[ -f "$file" ]] || return 1
  raw="$(awk -v k="$key" '
    BEGIN { found = 0 }
    /^[[:space:]]*#/ { next }
    {
      line = $0
      sub(/\r$/, "", line)
      if (index(line, k "=") == 1) {
        print substr(line, length(k) + 2)
        found = 1
        exit
      }
    }
    END { if (!found) exit 1 }
  ' "$file")" || return 1
  if [[ "$raw" == \"*\" && "$raw" == *\" && ${#raw} -ge 2 ]]; then
    raw="${raw:1:${#raw}-2}"
  elif [[ "$raw" == \'*\' && "$raw" == *\' && ${#raw} -ge 2 ]]; then
    raw="${raw:1:${#raw}-2}"
  fi
  printf '%s' "$raw"
}

fix_env_permissions() {
  [[ -f "$ENV_FILE" ]] || return 0
  run_root chmod 600 "$ENV_FILE"
  if (( EUID == 0 )); then
    run_root chown "$APP_USER:$APP_GROUP" "$ENV_FILE"
  fi
}

backup_env_once() {
  (( ENV_BACKED_UP == 1 )) && return 0
  local ts backup
  ts="$(date +%Y%m%d-%H%M%S)-$$"
  backup="${ENV_FILE}.bak.${ts}"
  cp -p -- "$ENV_FILE" "$backup"
  chmod 600 -- "$backup"
  if (( EUID == 0 )); then
    chown "$APP_USER:$APP_GROUP" "$backup" 2>/dev/null || true
  fi
  ENV_BACKED_UP=1
  ENV_BACKUP_PATH="$backup"
  log "Environment file backed up to: $backup (mode 600)"
}

env_set() {
  local key="$1" value="$2" file="$3" tmp
  backup_env_once
  tmp="$(mktemp "${file}.tmp.XXXXXX")"
  TMP_FILES+=("$tmp")
  chmod 600 "$tmp"
  awk -v k="$key" -v v="$value" '
    BEGIN { done = 0 }
    {
      line = $0
      sub(/\r$/, "", line)
      if (index(line, k "=") == 1) {
        print k "=\"" v "\""
        done = 1
        next
      }
      print $0
    }
    END { if (!done) print k "=\"" v "\"" }
  ' "$file" > "$tmp"
  mv -- "$tmp" "$file"
  fix_env_permissions
  ENV_MODIFIED=1
}

env_append() {
  local key="$1" value="$2" file="$3"
  backup_env_once
  printf '\n%s="%s"\n' "$key" "$value" >> "$file"
  fix_env_permissions
  ENV_MODIFIED=1
}

env_append_raw() {
  local line="$1" file="$2"
  backup_env_once
  printf '%s\n' "$line" >> "$file"
  fix_env_permissions
  ENV_MODIFIED=1
}

gen_secret() {
  openssl rand -base64 48 | tr '+/' '-_' | tr -d '=\n'
}

gen_db_password() {
  openssl rand -base64 48 | tr '+/' '-_' | tr -d '=\n' | cut -c1-40
}

ensure_env_value() {
  local key="$1" value="$2" file="$3" current
  if current="$(env_get "$key" "$file" 2>/dev/null)"; then
    if [[ -z "$current" ]]; then
      env_set "$key" "$value" "$file"
      log "Filled empty ${key} in .env (existing keys preserved)."
    fi
  else
    env_append "$key" "$value" "$file"
    log "Added ${key} to .env (existing keys preserved)."
  fi
}

install_apt_packages() {
  local packages=(git curl ca-certificates openssl gnupg postgresql postgresql-client poppler-utils iproute2 rsync)
  local missing=() p
  for p in "${packages[@]}"; do
    if ! dpkg -s "$p" >/dev/null 2>&1; then
      missing+=("$p")
    fi
  done
  if (( ${#missing[@]} == 0 )); then
    log "Base packages already installed."
    return 0
  fi
  log "Installing packages: ${missing[*]}"
  run_root apt-get update
  run_root env DEBIAN_FRONTEND=noninteractive apt-get install -y "${missing[@]}"
}

node_version_supported() {
  local version="$1" major minor
  version="${version#v}"
  major="${version%%.*}"
  minor="${version#*.}"; minor="${minor%%.*}"
  [[ "$major" =~ ^[0-9]+$ && "$minor" =~ ^[0-9]+$ ]] || return 1
  (( major >= 24 )) && return 0
  (( major == 22 && minor >= 12 )) && return 0
  (( major == 20 && minor >= 19 )) && return 0
  return 1
}

resolve_node_paths() {
  NODE_BIN="$(command -v node 2>/dev/null || true)"
  NPM_BIN="$(command -v npm 2>/dev/null || true)"
  [[ -n "$NODE_BIN" ]] || die "node was not found after installation."
  [[ -n "$NPM_BIN" ]] || die "npm was not found after installation."
  NPM_CLI_JS="$(readlink -f -- "$NPM_BIN")"
  [[ -f "$NPM_CLI_JS" ]] || die "Cannot resolve the npm CLI entry point from $NPM_BIN."
  NEXT_CLI="$REPO_DIR/node_modules/next/dist/bin/next"
  APP_PATH="$(dirname -- "$NODE_BIN"):/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
}

install_prerequisites() {
  section "System prerequisites"
  if (( DRY_RUN )); then
    log "[dry-run] Would install missing apt packages: git curl ca-certificates openssl gnupg postgresql postgresql-client poppler-utils iproute2 rsync"
    log "[dry-run] Would use existing Node.js if it satisfies Next.js 16.5 and Prisma 7.10.1, otherwise install Node.js 22 LTS from NodeSource."
    # Best-effort resolution for display only.
    NODE_BIN="$(command -v node 2>/dev/null || echo /usr/bin/node)"
    NPM_BIN="$(command -v npm 2>/dev/null || echo /usr/bin/npm)"
    NEXT_CLI="$REPO_DIR/node_modules/next/dist/bin/next"
    return 0
  fi

  install_apt_packages

  local node_version=""
  if have node; then node_version="$(node -v 2>/dev/null || true)"; fi
  if [[ -n "$node_version" ]] && node_version_supported "$node_version"; then
    log "Existing Node.js ${node_version} is supported."
  else
    if [[ -n "$node_version" ]]; then
      warn "Installed Node.js ${node_version} is not supported by Prisma 7.10.1/Next.js 16.5; installing Node.js 22 LTS."
    else
      log "Node.js not found; installing Node.js 22 LTS."
    fi
    run_root install -d -m 0755 /etc/apt/keyrings
    curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
      | run_root gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
    run_root chmod 0644 /etc/apt/keyrings/nodesource.gpg
    printf 'deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main\n' \
      | run_root tee /etc/apt/sources.list.d/nodesource.list >/dev/null
    run_root apt-get update
    run_root env DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
  fi

  resolve_node_paths
  node_version="$(node -v)"
  node_version_supported "$node_version" || die "Unsupported Node.js version after installation: ${node_version}. Prisma 7.10.1 requires ^20.19, ^22.12, or >=24."
  log "Node.js: ${node_version} ($NODE_BIN)"
  log "npm: $(npm -v) ($NPM_BIN)"
  log "PostgreSQL: $(psql --version | head -n1)"
  log "pg_dump: $(pg_dump --version | head -n1)"
  log "PDF validator: $(pdfinfo -v 2>&1 | head -n1)"
  ok "Prerequisites verified."
}

postgres_is_running() {
  have pg_isready && pg_isready -h "$DB_HOST" -p "$DB_PORT" >/dev/null 2>&1
}

ensure_postgres_running() {
  section "PostgreSQL service"
  if (( DRY_RUN )); then
    log "[dry-run] Would enable and start PostgreSQL, then verify it listens only on localhost:${DB_PORT}."
    return 0
  fi

  run_root systemctl enable --now postgresql

  local _i
  for _i in $(seq 1 30); do
    postgres_is_running && break
    sleep 1
  done
  postgres_is_running || die "PostgreSQL did not become ready on ${DB_HOST}:${DB_PORT}. Check: sudo systemctl status postgresql --no-pager"

  local listen_addresses
  listen_addresses="$(run_as_postgres psql -tAc 'SHOW listen_addresses' 2>/dev/null | tr -d '[:space:]')"
  case "$listen_addresses" in
    localhost|127.0.0.1|"") ;;
    *) die "PostgreSQL listen_addresses='${listen_addresses}' is not local-only. Refusing to continue. Set listen_addresses='localhost' in postgresql.conf, reload PostgreSQL, then rerun." ;;
  esac

  if have ss; then
    local public_5432
    public_5432="$(ss -ltn 2>/dev/null | awk '$4 ~ /:5432$/ && $4 !~ /^127\.0\.0\.1:5432$/ && $4 !~ /^\[::1\]:5432$/ {print}')"
    [[ -z "$public_5432" ]] || die "PostgreSQL appears to listen on a non-loopback interface: ${public_5432}. Close it before deploying."
  fi
  ok "PostgreSQL is running and local-only on ${DB_HOST}:${DB_PORT}."
}

pg_query() {
  run_as_postgres psql -v ON_ERROR_STOP=1 -tAc "$1"
}

role_exists() {
  [[ "$(pg_query "SELECT 1 FROM pg_roles WHERE rolname = '${DB_USER}'")" == "1" ]]
}

database_exists() {
  [[ "$(pg_query "SELECT 1 FROM pg_database WHERE datname = '${DB_NAME}'")" == "1" ]]
}

create_role_with_password() {
  local password="$1"
  log "Creating PostgreSQL role ${DB_USER} (password generated/kept securely; never printed)."
  KODIKOS_DB_PASSWORD="$password" KODIKOS_DB_USER="$DB_USER" "$NODE_BIN" -e '
    const user = (process.env.KODIKOS_DB_USER || "").replace(/"/g, "\"\"");
    const pass = (process.env.KODIKOS_DB_PASSWORD || "").replace(/\x27/g, "\x27\x27");
    process.stdout.write(`CREATE ROLE "${user}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD \x27${pass}\x27;\n`);
  ' | run_as_postgres psql -v ON_ERROR_STOP=1 -q
}

create_database_if_missing() {
  if database_exists; then
    log "Database ${DB_NAME} already exists; it will not be recreated or reset."
    return 0
  fi
  log "Creating database ${DB_NAME} owned by ${DB_USER}."
  run_as_postgres psql -v ON_ERROR_STOP=1 -q -c "CREATE DATABASE \"${DB_NAME}\" OWNER \"${DB_USER}\" ENCODING 'UTF8' TEMPLATE template0"
}

check_existing_table_ownership() {
  database_exists || return 0
  local bad
  bad="$(run_as_postgres psql -d "$DB_NAME" -v ON_ERROR_STOP=1 -tAc "SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tableowner <> '${DB_USER}'" 2>/dev/null | tr -d '[:space:]')"
  [[ "$bad" =~ ^[0-9]+$ ]] || die "Could not inspect table ownership in ${DB_NAME}. Refusing to apply migrations."
  if (( bad > 0 )); then
    die "Database ${DB_NAME} contains ${bad} table(s) owned by another role. Refusing to modify existing data. Resolve ownership manually or use a dedicated empty production database."
  fi
}

grant_db_privileges() {
  run_as_postgres psql -v ON_ERROR_STOP=1 -q -c "GRANT CONNECT ON DATABASE \"${DB_NAME}\" TO \"${DB_USER}\";"
  run_as_postgres psql -d "$DB_NAME" -v ON_ERROR_STOP=1 -q -c "GRANT USAGE, CREATE ON SCHEMA public TO \"${DB_USER}\";"
}

test_db_auth() {
  local password="$1" output
  output="$(env PGPASSWORD="$password" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -tAc 'SELECT 1' 2>&1)" && return 0
  DB_AUTH_ERR="$output"
  return 1
}

prompt_existing_db_password() {
  local attempt password
  if [[ ! -t 0 && ! -r /dev/tty ]]; then
    return 1
  fi
  for attempt in 1 2 3; do
    printf 'Existing PostgreSQL role %s detected. Enter its current password (hidden, attempt %s/3): ' "$DB_USER" "$attempt" >&2
    if [[ -r /dev/tty ]]; then
      IFS= read -r -s password < /dev/tty || true
    else
      IFS= read -r -s password || true
    fi
    printf '\n' >&2
    if [[ -z "$password" ]]; then
      warn "Password cannot be empty."
      continue
    fi
    if test_db_auth "$password"; then
      DB_PASSWORD="$password"
      return 0
    fi
    warn "Authentication failed for the existing role."
  done
  unset password
  return 1
}

resolve_db_credentials() {
  section "PostgreSQL role and database"

  local env_db_url=""
  if (( ENV_EXISTS )) && env_db_url="$(env_get DATABASE_URL "$ENV_FILE" 2>/dev/null)" && [[ -n "$env_db_url" ]]; then
    parse_db_url_node "$env_db_url" || die "Could not parse DATABASE_URL from $ENV_FILE."
    validate_db_url_components "$DB_URL_PROTO" "$DB_URL_USER" "$DB_URL_HOST" "$DB_URL_PORT" "$DB_URL_NAME"
    DB_PASSWORD="$DB_URL_PASS"
  fi

  if (( UPDATE_MODE )); then
    role_exists || die "--update requires the existing PostgreSQL role ${DB_USER}. Run without --update to install/repair."
    database_exists || die "--update requires the existing database ${DB_NAME}. Run without --update to install/repair."
  fi

  check_existing_table_ownership

  if role_exists; then
    log "PostgreSQL role ${DB_USER} already exists; checking authentication."
    if [[ -n "$DB_PASSWORD" ]] && test_db_auth "$DB_PASSWORD"; then
      log "Existing database credentials verified."
    else
      warn "The existing role could not be authenticated with the available password."
      if prompt_existing_db_password; then
        DB_PASSWORD_CHANGED=1
        log "Existing database password verified and will be written to .env (value not displayed)."
      else
        die "Role ${DB_USER} exists but its password could not be verified. The script will not reset it. Set the password manually as the postgres user, update DATABASE_URL in ${ENV_FILE}, or rerun and enter the correct password."
      fi
    fi
  else
    if [[ -z "$DB_PASSWORD" ]]; then
      DB_PASSWORD="$(gen_db_password)"
    fi
    create_role_with_password "$DB_PASSWORD"
  fi

  create_database_if_missing
  check_existing_table_ownership
  grant_db_privileges

  test_db_auth "$DB_PASSWORD" || die "PostgreSQL authentication failed for ${DB_USER}@${DB_HOST}:${DB_PORT}/${DB_NAME}. Check pg_hba.conf for a local scram-sha-256 rule, then rerun. Error: ${DB_AUTH_ERR:-unknown}"
  ok "Database role/database ready; authentication verified."
}

ensure_upload_storage() {
  section "Persistent upload storage"
  if (( DRY_RUN )); then
    log "[dry-run] Would create/chown ${UPLOAD_DIR} and its tmp/files subdirectories for ${APP_USER}."
    return 0
  fi
  run_root install -d -m 0750 -o "$APP_USER" -g "$APP_GROUP" "$UPLOAD_DIR"
  run_root install -d -m 0750 -o "$APP_USER" -g "$APP_GROUP" "$UPLOAD_DIR/tmp"
  run_root install -d -m 0750 -o "$APP_USER" -g "$APP_GROUP" "$UPLOAD_DIR/files"
  run_as_app test -w "$UPLOAD_DIR" || die "Upload directory is not writable by ${APP_USER}: $UPLOAD_DIR"
  ok "Upload directory ready: $UPLOAD_DIR (owned by ${APP_USER}:${APP_GROUP}, mode 750)."
}

prepare_env_file() {
  section "Production environment file"

  if (( DRY_RUN )); then
    if (( ENV_EXISTS )); then
      log "[dry-run] Would preserve ${ENV_FILE}, keep existing secrets, and add only missing required keys. Mode would be 600."
    else
      log "[dry-run] Would create ${ENV_FILE} with mode 600 and generate DATABASE_URL, TEAM_CODE_HMAC_KEY, SESSION_SECRET, UPLOAD_DIR, TMP_MAX_AGE, and empty optional GitHub keys."
    fi
    return 0
  fi

  local needs_database_url=0
  if ! env_has DATABASE_URL "$ENV_FILE" || [[ -z "$(env_get DATABASE_URL "$ENV_FILE" 2>/dev/null)" ]]; then
    needs_database_url=1
  fi
  if (( DB_PASSWORD_CHANGED )); then
    needs_database_url=1
  fi

  if (( ! ENV_EXISTS )); then
    umask 077
    : > "$ENV_FILE"
    fix_env_permissions
    env_append DATABASE_URL "" "$ENV_FILE"
    env_append TEAM_CODE_HMAC_KEY "" "$ENV_FILE"
    env_append SESSION_SECRET "" "$ENV_FILE"
    env_append GITHUB_APP_ID "" "$ENV_FILE"
    env_append GITHUB_APP_PRIVATE_KEY "" "$ENV_FILE"
    env_append GITHUB_WEBHOOK_SECRET "" "$ENV_FILE"
    env_append GITHUB_APP_SLUG "" "$ENV_FILE"
    env_append UPLOAD_DIR "$UPLOAD_DIR_DEFAULT" "$ENV_FILE"
    env_append TMP_MAX_AGE "6h" "$ENV_FILE"
    ENV_EXISTS=1
    log "Created ${ENV_FILE} with mode 600."
  fi

  [[ -f "$ENV_FILE" ]] || die "Environment file was not created: $ENV_FILE"
  [[ -L "$ENV_FILE" ]] && die "$ENV_FILE is a symbolic link. Refusing to write secrets through it."

  if (( needs_database_url )); then
    local encoded
    encoded="$(url_encode_node "$DB_PASSWORD")"
    env_set DATABASE_URL "postgresql://${DB_USER}:${encoded}@${DB_HOST}:${DB_PORT}/${DB_NAME}" "$ENV_FILE"
    log "DATABASE_URL written to .env (password not displayed)."
  fi

  ensure_env_value TEAM_CODE_HMAC_KEY "$(gen_secret)" "$ENV_FILE"
  ensure_env_value SESSION_SECRET "$(gen_secret)" "$ENV_FILE"
  ensure_env_value GITHUB_APP_ID "" "$ENV_FILE"
  ensure_env_value GITHUB_APP_PRIVATE_KEY "" "$ENV_FILE"
  ensure_env_value GITHUB_WEBHOOK_SECRET "" "$ENV_FILE"
  ensure_env_value GITHUB_APP_SLUG "" "$ENV_FILE"
  ensure_env_value UPLOAD_DIR "$UPLOAD_DIR_DEFAULT" "$ENV_FILE"
  ensure_env_value TMP_MAX_AGE "6h" "$ENV_FILE"

  UPLOAD_DIR="$(env_get UPLOAD_DIR "$ENV_FILE")"
  validate_upload_dir "$UPLOAD_DIR"
  fix_env_permissions
  ok "Environment file ready: $ENV_FILE (mode 600, existing secrets preserved)."
  if (( ENV_BACKED_UP )); then
    log "Previous .env backup: $ENV_BACKUP_PATH"
  fi
  if (( ENV_MODIFIED == 0 )); then
    log "No environment changes were required."
  fi
}

backup_database_if_needed() {
  section "Pre-migration database backup"
  if (( DRY_RUN )); then
    log "[dry-run] Would create a protected pg_dump backup in ${BACKUP_DIR} when ${DB_NAME} already contains tables."
    return 0
  fi
  local table_count="0"
  if database_exists; then
    table_count="$(run_as_postgres psql -d "$DB_NAME" -v ON_ERROR_STOP=1 -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'" 2>/dev/null | tr -d '[:space:]')"
  fi
  if [[ ! "$table_count" =~ ^[0-9]+$ ]]; then
    warn "Could not count existing tables; skipping automatic backup (database may be empty)."
    return 0
  fi
  if (( table_count == 0 )); then
    log "Database ${DB_NAME} has no application tables yet; no pre-migration backup needed."
    return 0
  fi

  local ts file
  ts="$(date +%Y%m%d-%H%M%S)"
  file="${BACKUP_DIR}/${DB_NAME}-${ts}-${GIT_COMMIT}.dump"
  run_root install -d -m 0700 -o "$APP_USER" -g "$APP_GROUP" "$BACKUP_DIR"
  log "Backing up ${DB_NAME} to ${file} (mode 600)."
  (
    umask 077
    run_as_app env PGPASSWORD="$DB_PASSWORD" pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -Fc -f "$file"
  )
  chmod 600 "$file" 2>/dev/null || true
  log "Pre-migration backup created: $file"
  ok "Database backup complete."
  DB_BACKUP_PATH="$file"
}

apply_migrations() {
  section "Prisma migrations"
  if (( DRY_RUN )); then
    log "[dry-run] Would run: prisma generate"
    log "[dry-run] Would run: prisma migrate deploy"
    log "[dry-run] Would run: prisma migrate status"
    return 0
  fi

  log "Generating Prisma Client."
  run_as_app_in_repo env PRISMA_HIDE_UPDATE_MESSAGE=1 CHECKPOINT_DISABLE=1 \
    "$NODE_BIN" "$REPO_DIR/node_modules/prisma/build/index.js" generate

  log "Applying pending migrations with 'prisma migrate deploy' (never reset)."
  local output status
  set +e
  output="$(run_as_app_in_repo env PRISMA_HIDE_UPDATE_MESSAGE=1 CHECKPOINT_DISABLE=1 \
    "$NODE_BIN" "$REPO_DIR/node_modules/prisma/build/index.js" migrate deploy 2>&1)"
  status=$?
  set -e
  printf '%s\n' "$output"
  if (( status != 0 )); then
    err "Migration deployment failed. The database was NOT reset and no data was deleted."
    [[ -n "${DB_BACKUP_PATH:-}" ]] && err "A pre-migration backup is available at: ${DB_BACKUP_PATH}"
    err "Do not run 'prisma migrate reset'. Review the error above, fix the migration, or restore a verified backup per docs/OPENSCALER_DEPLOYMENT.md."
    exit 1
  fi

  log "Verifying migration status."
  set +e
  output="$(run_as_app_in_repo env PRISMA_HIDE_UPDATE_MESSAGE=1 CHECKPOINT_DISABLE=1 \
    "$NODE_BIN" "$REPO_DIR/node_modules/prisma/build/index.js" migrate status 2>&1)"
  status=$?
  set -e
  if (( status != 0 )); then
    printf '%s\n' "$output" >&2
    die "Prisma migration status is not clean. Do not reset the database; resolve pending/failed migrations first."
  fi
  ok "Database schema is up to date."
}

ensure_runtime_read_access() {
  # Runtime user must be able to read the built app and .env, but must not own source.
  (( DRY_RUN )) && return 0
  run_root chmod -R u=rwX,go=rX "$REPO_DIR"
  if [[ -f "$ENV_FILE" ]]; then
    run_root chown "$APP_USER":"$APP_GROUP" "$ENV_FILE"
    run_root chmod 600 "$ENV_FILE"
  fi
  if [[ -d "$UPLOAD_DIR" ]]; then
    run_root chown -R "$APP_USER":"$APP_GROUP" "$UPLOAD_DIR"
    run_root chmod 750 "$UPLOAD_DIR"
    [[ -d "$UPLOAD_DIR/tmp" ]] && run_root chmod 750 "$UPLOAD_DIR/tmp" || true
    [[ -d "$UPLOAD_DIR/files" ]] && run_root chmod 750 "$UPLOAD_DIR/files" || true
  fi
}

install_app_dependencies() {
  section "Application dependencies"
  if (( DRY_RUN )); then
    log "[dry-run] Would run: npm ci --include=dev (exact lockfile; no dependency upgrades)"
    log "[dry-run] Would run: prisma generate"
    return 0
  fi
  [[ -f "$REPO_DIR/package-lock.json" ]] || die "package-lock.json is missing; npm ci cannot run."
  log "Running npm ci --include=dev (this may delete and recreate node_modules only)."
  run_as_app_in_repo env NODE_ENV=development NEXT_TELEMETRY_DISABLED=1 \
    "$NODE_BIN" "$NPM_CLI_JS" ci --include=dev --no-audit --no-fund
  [[ -f "$REPO_DIR/node_modules/next/dist/bin/next" ]] || die "Next.js CLI is missing after npm ci."
  [[ -f "$REPO_DIR/node_modules/prisma/build/index.js" ]] || die "Prisma CLI is missing after npm ci."
  NEXT_CLI="$REPO_DIR/node_modules/next/dist/bin/next"
  ensure_runtime_read_access
  ok "Dependencies installed from package-lock.json."
}

backup_next_build() {
  NEXT_BACKUP_PATH=""
  (( DRY_RUN )) && return 0
  [[ -d "$REPO_DIR/.next" ]] || return 0
  if ! systemctl is-active --quiet "$SERVICE_NAME" 2>/dev/null; then
    return 0
  fi
  run_root install -d -m 0700 -o "$APP_USER" -g "$APP_GROUP" "$BACKUP_DIR"
  local ts
  ts="$(date +%Y%m%d-%H%M%S)"
  NEXT_BACKUP_PATH="${BACKUP_DIR}/next-${ts}-${GIT_COMMIT}"
  log "Backing up the current production build to ${NEXT_BACKUP_PATH} before rebuilding."
  run_as_app cp -a -- "$REPO_DIR/.next" "$NEXT_BACKUP_PATH"
}

restore_next_build() {
  [[ -n "${NEXT_BACKUP_PATH:-}" && -d "${NEXT_BACKUP_PATH:-}" ]] || return 0
  warn "Restoring the previous .next build so the running service is not left with a broken build."
  rm -rf -- "$REPO_DIR/.next"
  run_as_app cp -a -- "$NEXT_BACKUP_PATH" "$REPO_DIR/.next"
  log "Previous build restored from: $NEXT_BACKUP_PATH"
}

build_app() {
  section "Production build"
  if (( DRY_RUN )); then
    log "[dry-run] Would back up the existing .next (when the service is running) and run: npm run build"
    log "[dry-run] Would stop before restarting the service if the build fails."
    return 0
  fi

  backup_next_build
  log "Running npm run build."
  local status
  set +e
  run_as_app_in_repo env NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 \
    "$NODE_BIN" "$NPM_CLI_JS" run build
  status=$?
  set -e
  if (( status != 0 )); then
    restore_next_build
    err "Production build failed. The systemd service was NOT restarted."
    err "Fix the build on the VM, then rerun: ./${SCRIPT_NAME} --update"
    exit 1
  fi
  if [[ -n "${NEXT_BACKUP_PATH:-}" && -d "${NEXT_BACKUP_PATH:-}" ]]; then
    rm -rf -- "$NEXT_BACKUP_PATH"
  fi
  [[ -f "$REPO_DIR/.next/BUILD_ID" ]] || die "Build completed but .next/BUILD_ID is missing; refusing to start the service."
  ensure_runtime_read_access
  ok "Production build completed."
}

systemd_unit_content() {
  cat <<EOF
[Unit]
Description=Kodikos Submission Platform
Documentation=file://${REPO_DIR}/docs/OPENSCALER_DEPLOYMENT.md
After=network-online.target postgresql.service
Wants=network-online.target postgresql.service

[Service]
Type=simple
User=${APP_USER}
Group=${APP_GROUP}
WorkingDirectory=${REPO_DIR}
Environment=NODE_ENV=production
Environment=PORT=${APP_PORT}
Environment=NEXT_TELEMETRY_DISABLED=1
ExecStart="${NODE_BIN}" "${NEXT_CLI}" start -H ${APP_HOST} -p ${APP_PORT}
Restart=on-failure
RestartSec=5
StartLimitIntervalSec=60
StartLimitBurst=10
TimeoutStartSec=120
TimeoutStopSec=30
KillSignal=SIGINT
SyslogIdentifier=kodikos
StandardOutput=journal
StandardError=journal
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
LockPersonality=true

[Install]
WantedBy=multi-user.target
EOF
}

install_systemd_unit() {
  section "systemd service"
  local unit_tmp
  unit_tmp="$(mktemp_file)"

  if (( DRY_RUN )); then
    if [[ -n "$NODE_BIN" ]]; then
      NEXT_CLI="$REPO_DIR/node_modules/next/dist/bin/next"
      log "[dry-run] Planned ${SERVICE_FILE} (User=${APP_USER}, Group=${APP_GROUP}):"
      systemd_unit_content | sed 's/^/[dry-run]   /'
    else
      log "[dry-run] Would write ${SERVICE_FILE} to run Next.js as ${APP_USER}:${APP_GROUP}, bound to ${APP_HOST}:${APP_PORT}."
    fi
    log "[dry-run] Would back up an existing Kodikos unit, run systemctl daemon-reload, enable, and restart ${SERVICE_NAME}."
    return 0
  fi

  [[ -x "$NODE_BIN" ]] || die "Node.js executable is not executable: $NODE_BIN"
  [[ -f "$NEXT_CLI" ]] || die "Next.js CLI not found: $NEXT_CLI"

  systemd_unit_content > "$unit_tmp"
  chmod 0644 "$unit_tmp"

  if [[ -e "$SERVICE_FILE" ]]; then
    grep -qi 'kodikos' "$SERVICE_FILE" || die "$SERVICE_FILE is not a Kodikos unit; refusing to replace it."
    local backup
    backup="${SERVICE_FILE}.bak.$(date +%Y%m%d-%H%M%S)-$$"
    cp -p -- "$SERVICE_FILE" "$backup"
    chmod 600 -- "$backup" 2>/dev/null || true
    log "Previous systemd unit backed up to: $backup"
  fi

  run_root install -m 0644 "$unit_tmp" "$SERVICE_FILE"
  run_root systemctl daemon-reload
  run_root systemctl enable "$SERVICE_NAME"
  run_root systemctl reset-failed "$SERVICE_NAME" 2>/dev/null || true
  log "Starting ${SERVICE_NAME}."
  run_root systemctl restart "$SERVICE_NAME"
  ok "systemd unit installed and service restarted."
}

wait_for_health() {
  local body
  local _i
  for _i in $(seq 1 90); do
    body="$(curl -fsS --max-time 5 "http://${APP_HOST}:${APP_PORT}/api/health" 2>/dev/null || true)"
    if [[ "$body" == *'"status":"ok"'* && "$body" == *'"database":"up"'* ]]; then
      HEALTH_BODY="$body"
      return 0
    fi
    sleep 1
  done
  return 1
}

verify_service() {
  section "Final verification"
  if (( DRY_RUN )); then
    log "[dry-run] Would verify: systemctl status kodikos, /api/health, PostgreSQL loopback binding, upload write access, pdfinfo, and public/login page responses."
    return 0
  fi

  systemctl is-active --quiet "$SERVICE_NAME" || {
    run_root systemctl status "$SERVICE_NAME" --no-pager || true
    run_root journalctl -u "$SERVICE_NAME" -n 80 --no-pager || true
    die "${SERVICE_NAME} is not active. Review the logs above."
  }

  if ! wait_for_health; then
    err "Health check did not return {\"status\":\"ok\",\"database\":\"up\"} within 90 seconds."
    run_root systemctl status "$SERVICE_NAME" --no-pager || true
    run_root journalctl -u "$SERVICE_NAME" -n 120 --no-pager || true
    die "Application health check failed. The build succeeded, but the service is not healthy."
  fi
  ok "Health endpoint: ${HEALTH_BODY}"

  local bind_line
  bind_line="$(ss -ltn 2>/dev/null | awk -v p=":${APP_PORT}" '$4 ~ p"$" {print; exit}')"
  [[ -n "$bind_line" ]] || die "No listener found on port ${APP_PORT}."
  if [[ "$bind_line" != *"${APP_HOST}:${APP_PORT}"* ]]; then
    die "Service is listening on an unexpected address: ${bind_line}. Expected ${APP_HOST}:${APP_PORT}."
  fi
  ok "Application is bound to ${APP_HOST}:${APP_PORT} only."

  if have ss; then
    local public_pg
    public_pg="$(ss -ltn 2>/dev/null | awk '$4 ~ /:5432$/ && $4 !~ /^127\.0\.0\.1:5432$/ && $4 !~ /^\[::1\]:5432$/ {print}')"
    [[ -z "$public_pg" ]] || die "PostgreSQL is listening publicly: ${public_pg}"
  fi
  ok "PostgreSQL is not exposed on a public interface."

  run_as_app test -w "$UPLOAD_DIR" || die "Upload directory is not writable by ${APP_USER}: $UPLOAD_DIR"
  ok "Upload directory is writable: $UPLOAD_DIR"

  have pdfinfo || die "pdfinfo is not installed; PDF validation would fail."
  pdfinfo -v >/dev/null 2>&1 || die "pdfinfo is present but not runnable."
  ok "PDF validation dependency (pdfinfo) is available."

  local path code
  for path in / /guidelines /login /mentor/login; do
    code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "http://${APP_HOST}:${APP_PORT}${path}" || true)"
    case "$code" in
      200|204|301|302|303|307|308) log "Page ${path} -> HTTP ${code}" ;;
      *) die "Expected a successful response from ${path}, got HTTP ${code:-no response}." ;;
    esac
  done
  ok "Public and login pages respond."

  run_root systemctl status "$SERVICE_NAME" --no-pager || true
}

admin_exists() {
  local rc
  set +e
  ( cd -- "$REPO_DIR" && run_as_app "$NODE_BIN" scripts/bootstrap-admin.mjs --check ) >/dev/null 2>&1
  rc=$?
  set -e
  case "$rc" in
    0) return 0 ;;
    3) return 1 ;;
    *) die "Could not query staff_users for an existing administrator (helper exit ${rc}). Refusing to create or reset anything until the database and migrations are healthy." ;;
  esac
}

bootstrap_admin() {
  section "Initial administrator"
  if (( DRY_RUN )); then
    log "[dry-run] Would check the staff_users table; if no admin exists, would create one with a generated Argon2id password and print the credentials once on the terminal."
    return 0
  fi

  if admin_exists; then
    log "An administrator account already exists. No duplicate was created and no password was reset."
    log "The existing administrator password cannot be retrieved (only its Argon2id hash is stored)."
    return 0
  fi

  if (( UPDATE_MODE )); then
    warn "No administrator exists, but --update never creates one. Run without --update if initial provisioning is still required."
    return 0
  fi

  if [[ ! -w /dev/tty && ! -t 1 ]]; then
    die "Initial admin creation needs an interactive terminal so the generated password can be shown once without being written to a file or log. Re-run from an SSH terminal (not with output redirected)."
  fi

  local email="$ADMIN_EMAIL_ARG" host="$PUBLIC_HOSTNAME_ARG"
  if [[ -z "$email" ]]; then
    if [[ -t 0 ]]; then
      printf 'Initial administrator email [admin@kodikos.local]: ' >&2
      IFS= read -r email || true
    fi
    email="${email:-admin@kodikos.local}"
  fi
  if [[ ! "$email" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; then
    die "Invalid administrator email: $email"
  fi

  if [[ -z "$host" && -t 0 ]]; then
    printf 'Public Cloudflare hostname for the login URL (optional, e.g. kodikos.example.com): ' >&2
    IFS= read -r host || true
  fi

  local -a args=(scripts/bootstrap-admin.mjs --email "$email" --name "Kodikos Administrator")
  if [[ -n "$host" ]]; then
    args+=(--login-url "https://${host}/mentor/login")
  fi

  log "No administrator exists. Creating one now with a generated password..."
  ( cd -- "$REPO_DIR" && run_as_app "$NODE_BIN" "${args[@]}" )

  if ! admin_exists; then
    die "Admin bootstrap exited without a verified administrator row. No credentials were displayed as valid. Investigate the database and rerun."
  fi
  ok "Administrator account verified. Save the credentials printed above now; the password cannot be shown again."
}

resolve_paths() {
  BACKUP_DIR="${KODIKOS_BACKUP_DIR:-$BACKUP_DIR_DEFAULT}"
  UPLOAD_DIR="$UPLOAD_DIR_DEFAULT"
  if (( ENV_EXISTS )) && [[ -f "$ENV_FILE" ]]; then
    local upload=""
    if upload="$(env_get UPLOAD_DIR "$ENV_FILE" 2>/dev/null)" && [[ -n "$upload" ]]; then
      UPLOAD_DIR="$upload"
    fi
  fi
}

print_dry_run_plan() {
  section "Dry-run plan (no changes made)"
  log "1. Install missing OS packages and a supported Node.js if required."
  log "2. Enable/start PostgreSQL, verify it is local-only."
  log "3. Ensure role ${DB_USER} and database ${DB_NAME} exist without dropping/recreating anything; verify credentials."
  log "4. Create or repair ${ENV_FILE} with mode 600; preserve existing secrets; generate only missing values."
  log "5. Create/chown persistent upload storage at ${UPLOAD_DIR}."
  log "6. Run npm ci from package-lock.json and generate Prisma Client."
  if [[ -d "$REPO_DIR/.next" ]] && systemctl is-active --quiet "$SERVICE_NAME" 2>/dev/null; then
    log "7. Back up the current .next build, then apply pending Prisma migrations (with a database backup when data exists)."
  else
    log "7. Apply pending Prisma migrations (with a database backup when data exists)."
  fi
  log "8. Run npm run build; refuse to restart the service on build failure."
  log "9. Back up an existing Kodikos unit, write ${SERVICE_FILE}, enable and restart ${SERVICE_NAME}."
  log "10. Verify health, loopback binding, upload permissions, pdfinfo, and page responses."
  if (( UPDATE_MODE )); then
    log "11. Leave the existing administrator untouched (update mode never creates or resets one)."
  else
    log "11. If no administrator exists, create one with a generated Argon2id password and print the credentials once on the terminal."
  fi
  log "Cloudflare Tunnel, DNS, credentials, and cloudflared are not touched by this script."
}

print_final_summary() {
  section "Deployment complete"
  printf '%s\n' "${C_GREEN}${C_BOLD}Kodikos is installed and running.${C_RESET}"
  printf '\n'
  printf 'Service:      %s\n' "$SERVICE_NAME"
  printf 'Health:       http://%s:%s/api/health\n' "$APP_HOST" "$APP_PORT"
  printf 'Local URL:    http://%s:%s\n' "$APP_HOST" "$APP_PORT"
  printf 'Repository:   %s\n' "$REPO_DIR"
  printf 'Branch/commit:%s / %s\n' "$GIT_BRANCH" "$GIT_COMMIT"
  printf 'Environment:  %s (mode 600)\n' "$ENV_FILE"
  printf 'Uploads:      %s\n' "$UPLOAD_DIR"
  printf 'Backups:      %s\n' "$BACKUP_DIR"
  if [[ -n "${DB_BACKUP_PATH:-}" ]]; then
    printf 'DB backup:    %s\n' "$DB_BACKUP_PATH"
  fi
  if [[ -n "${ENV_BACKUP_PATH:-}" ]]; then
    printf 'Env backup:   %s\n' "$ENV_BACKUP_PATH"
  fi
  printf '\n'
  printf '%sNext steps:%s\n' "$C_BOLD" "$C_RESET"
  printf '  1. Save the generated administrator credentials shown above if this was a first install.\n'
  printf '     The password cannot be recovered later; only its Argon2id hash is stored.\n'
  printf '  2. Point your EXISTING Cloudflare Tunnel public hostname origin to:\n'
  printf '       http://%s:%s\n' "$APP_HOST" "$APP_PORT"
  printf '     Do not create a new tunnel, change its ID/credentials/DNS, or restart cloudflared from this script.\n'
  printf '  3. Open https://<your-existing-hostname>/mentor/login in a browser.\n'
  printf '     The production __Host-kodikos_session cookie is Secure, so use HTTPS through Cloudflare;\n'
  printf '     plain http://127.0.0.1:%s will answer, but browsers will not keep the login cookie over HTTP.\n' "$APP_PORT"
  printf '  4. Configure Cloudflare edge rate limiting/WAF for /mentor/login and /login before public exposure.\n'
  printf '     Application-level login rate limiting is intentionally absent.\n'
  printf '  5. Import accepted teams later through the existing admin CSV import interface.\n'
  printf '\n'
  printf 'Useful commands:\n'
  printf '  sudo systemctl status %s --no-pager\n' "$SERVICE_NAME"
  printf '  sudo systemctl restart %s\n' "$SERVICE_NAME"
  printf '  sudo journalctl -u %s -f\n' "$SERVICE_NAME"
  printf '  curl -i http://%s:%s/api/health\n' "$APP_HOST" "$APP_PORT"
  printf '\nFull runbook: %s/docs/OPENSCALER_DEPLOYMENT.md\n' "$REPO_DIR"
}

run_dry_run() {
  section "Dry-run"
  install_prerequisites
  ensure_postgres_running
  log "[dry-run] Would ensure PostgreSQL role ${DB_USER} and database ${DB_NAME} exist, verify credentials, and preserve all data."
  log "[dry-run] Would not prompt for or create an administrator account."
  prepare_env_file
  ensure_upload_storage
  install_app_dependencies
  backup_database_if_needed
  apply_migrations
  build_app
  install_systemd_unit
  verify_service
  bootstrap_admin
  print_dry_run_plan

  if (( ${#BLOCKERS[@]} > 0 )); then
    printf '\n%sDry-run found %d blocker(s) that would stop a real installation:%s\n' "$C_RED" "${#BLOCKERS[@]}" "$C_RESET" >&2
    local b
    for b in "${BLOCKERS[@]}"; do printf '  - %s\n' "$b" >&2; done
    exit 2
  fi
  printf '\n%sDry-run finished: no blockers found. No changes were made.%s\n' "$C_GREEN" "$C_RESET"
}

run_install() {
  install_prerequisites
  ensure_postgres_running
  resolve_db_credentials
  prepare_env_file
  resolve_paths
  ensure_upload_storage
  install_app_dependencies
  backup_database_if_needed
  apply_migrations
  build_app
  install_systemd_unit
  verify_service
  bootstrap_admin
  print_final_summary
}

main() {
  parse_args "$@"
  preflight
  resolve_paths

  if (( DRY_RUN )); then
    run_dry_run
    return 0
  fi

  if (( UPDATE_MODE )); then
    log "Running in UPDATE mode: database, uploads, .env, secrets, admins, and Cloudflare are preserved."
  else
    log "Running in INSTALL/REPAIR mode."
  fi

  run_install
}

# Allow deployment-tooling tests to source functions without running main.
if [[ "${KODIKOS_DEPLOY_LIB_ONLY:-0}" == "1" ]]; then
  if [[ "${BASH_SOURCE[0]}" != "$0" ]]; then
    return 0
  fi
  exit 0
fi

main "$@"

