# GITHUB_VERIFICATION

Verifies each team's GitHub repository against the closing deadline, per D-16, D-26, D-27, F-02, F-04, F-05. Verified against official GitHub documentation on 2026-12-04 (sources S35-S38 in `SOURCES.md`). Items that are still unverified are marked explicitly; do not treat them as confirmed.

## 1. Principle
- **Commits before closing are allowed.** Only repository activity timestamped after the closing time (`closes_at`) is evidence of a violation (D-27).
- The initial SHA snapshot taken at first submission is **informational only**; it never defines a violation. A SHA that changes before closing is expected and acceptable.
- Any unavailable or unreliable verification result is **Inconclusive** and never an automatic penalty (D-16).

## 2. Statuses
| Status | Meaning |
|---|---|
| `pending` | Repository URL stored; not yet verified / awaiting App installation or first data |
| `verified` | Repository reachable and no activity after `closes_at` |
| `post_deadline_changes` | Server-provided activity timestamp is after `closes_at`; surfaced to staff for review |
| `inconclusive` | Verification unavailable/unreliable, App not installed, permission/API failure, or timestamps missing/conflicting. No penalty |
| `failed` | Reserved for a definitive negative that is not merely "unavailable" (e.g. repository does not exist / is not accessible and this is confirmed). Never used as a substitute for Inconclusive on an outage |

## 3. GitHub App
- A GitHub App, not an OAuth app and not personal access tokens.
- **Permissions (verified, S35-S37):** minimum practical set is **Contents: read** plus the mandatory **Metadata: read**. Contents:read is sufficient for the repository activities endpoint and for subscribing to `push` webhooks. Do not request write scopes.
- Installation: **only the repository owner can install the App** (F-05). Teams must do this before closing. Not installed = Inconclusive.
- Permission changes require each installing account to approve again; installations keep old permissions until then (S12). Finalise the permission set before any team installs.
- Authentication: App JWT for app-level calls, then an installation access token for repository calls. Never store tokens in logs or the database beyond their lifetime.
- Private repositories work through authorized installations; the App only sees repositories it is installed on.

## 4. Webhooks
- Subscribe to the `push` event. Required permission: **Contents: read** (verified, S37).
- Verify `X-Hub-Signature-256` on the **raw request body**: `sha256=` + hex HMAC-SHA256(body, webhook secret), compared with a timing-safe comparison. Reject on mismatch.
- Store `X-GitHub-Delivery` (GUID) for idempotency; processing the same delivery twice must have no additional effect. Also read `X-GitHub-Event`.
- Payload cap is **25 MB**; larger payloads are not delivered (S10). Reject or ignore oversize bodies safely.
- Webhook deliveries can be delayed, reordered, or missed. Do not rely on webhooks alone; reconcile with the activity API.

## 5. Reconciliation via the repository activities API
- Endpoint: `GET /repos/{owner}/{repo}/activity` (S11, S35). Required permission: Contents: read (verified, S36); the response advertises `X-Accepted-GitHub-Permissions`.
- Activity items carry `timestamp` (when the activity occurred), `activity_type`, `ref`, `before`, `after`, `actor`, and an `id`/`node_id`. They do **not** carry `pushed_at`; `pushed_at` belongs to the repository object (`GET /repos/{owner}/{repo}`).
- Query parameters include `direction`, `per_page`, `before`, `after`, `ref`, `actor`, `time_period`, `activity_type`. Paginate and reconcile until the window around `closes_at` is covered.
- Idempotent ingestion keyed by a stable identifier; store the observed times and activity types.
- Run reconciliation after closing (and retry on transient failure) so missing/delayed webhooks do not produce false results.

## 6. Timestamp comparison (F-02)
- Compare **server-provided GitHub times** to the platform's `closes_at`, both as absolute instants (UTC). Never trust a client-supplied time.
- Use webhook and activity-API times together; never one source alone.
- If the two disagree on whether activity is before or after closing, or data is missing, return **Inconclusive**.
- Not yet verified (do not assume): exactly which refs/activities update the repository object's `pushed_at`. This is why the activity feed is primary and `pushed_at` is corroboration only.

## 7. Detection procedure
1. At closing, capture the final repository state and the closing instant.
2. Shortly after closing, fetch activity since a safe margin before `closes_at`, plus repository metadata.
3. Classify each activity item by its server timestamp relative to `closes_at`.
4. Any activity strictly after `closes_at` -> `post_deadline_changes` with the evidence stored in `github_checks.details`.
5. No post-closing activity and successful queries -> `verified`.
6. Query failure, permission failure, missing installation, or conflicting times -> `inconclusive`.
7. Staff can review `post_deadline_changes`; the system records evidence but does not auto-penalise.

## 8. Data and operations
- Tables: `github_checks` and `github_deliveries` (see `DATABASE.md`).
- Secrets: App id, private key, webhook secret, and any client secret live only in environment secrets/secret storage; never in the repository, database dumps, logs, or audit meta.
- Roll key material with a documented procedure; verify signature acceptance after rotation.
- Rate-limit and retry GitHub API calls with backoff; classify rate limiting as Inconclusive, not failed.

## 9. Failure handling summary
| Situation | Result |
|---|---|
| App not installed (F-05) | Inconclusive |
| API/network transient failure or rate limit | Inconclusive |
| Missing/invalid signature on a webhook | Reject the delivery; rely on reconciliation |
| Duplicate delivery | Idempotent no-op |
| Webhook missed/delayed | Reconcile via activity API |
| Times disagree or missing | Inconclusive |
| Activity strictly after `closes_at` | post_deadline_changes (staff review) |

## 10. Explicitly unverified (do not present as confirmed)
- Exact refs/activities that update `pushed_at` (F-02).
- Behaviour against a real GitHub App installation and real webhook deliveries; must be exercised in the GitHub milestone with a test repository.
- Any GitHub Enterprise/plan-specific differences.
