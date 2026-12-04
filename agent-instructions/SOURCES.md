# SOURCES

Verified external sources. All fetched on 2026-12-04 (page "retrieved_at" metadata dates are 2026-12-03/04). Only official OpenCode docs so far.

| # | URL | Claims used | Slice |
|---|---|---|---|
| S1 | https://opencode.ai/docs/skills/ | V2 skills: locations, discovery, ID from path, frontmatter, precedence, loading, permissions, `skills` config array, HTTP catalogs | 01 |
| S2 | https://opencode.ai/v1/docs/skills/ | V1 skills: `name` must match directory, regex, 1-1024 char description, `permission.skill` object, `skill({name})` | 01 |
| S3 | https://opencode.ai/docs/migrate-v1/ | V1 vs V2 differences, install/migration notes, renamed config keys, AGENTS.md handling, `external_directory` default | 01 |
| S4 | https://opencode.ai/docs/instructions/ | AGENTS.md scope, load order, nested discovery, `instructions` array, CLAUDE.md fallback | 01 |
| S5 | https://opencode.ai/docs/compaction/ | `compaction.auto/keep.tokens/buffer/background`, `agents.compaction.model` | 01 |
| S6 | https://opencode.ai/docs/permissions/ | Ordered `permissions` rules, actions, defaults, `.env` read default, `external_directory` | 01 |
| S7 | https://opencode.ai/docs/agents/ | Agent files/JSONC, modes, built-ins, `steps`, permissions merging, subagents run in fresh context | 01 |
| S8 | https://opencode.ai/docs/ | Install commands (CLI curl for V2), Docker image tags | 01 |
| S9 | https://opencode.ai/docs/config/ | Config locations/precedence, `tool_output`, `warming` (off by default), `default_agent`, `instructions`, `references`, `experimental.todo` | 01 |

## Added with the owner decisions (Update A, after Slice 01; verified 2026-12-04)
The three OpenCode URLs requested (`/docs/config/`, `/docs/permissions/`, `/docs/skills/`) are already S9, S6 and S1 above (fetched in Slice 01). The installed version `opencode v2.3.0` is reported by the owner, not verified from the docs.

| # | URL | Verified | Claims used |
|---|---|---|---|
| S10 | https://docs.github.com/en/webhooks/webhook-events-and-payloads | PARTIAL: delivery headers and payload cap confirmed in GitHub Docs pages (Enterprise Server copies surfaced by search); the exact URL was not fetched | Deliveries carry `X-GitHub-Event`, `X-GitHub-Delivery` (GUID) and `X-Hub-Signature-256` (HMAC-SHA256 of the body with the webhook secret); payloads are capped at 25 MB and larger events are not delivered; App payloads carry an `installation` object. **To confirm in Slice 05:** push payload fields and the permission a GitHub App needs to subscribe to push |
| S11 | https://docs.github.com/en/rest/repos/repos#list-repository-activities | PARTIAL: page fetched (the section exists, API version 2026-03-10); the section text was cut off. Fields below are from GitHub's OpenAPI-derived reference (secondary) | Activity item: `id`, `node_id`, `before`, `after`, `ref`, `timestamp` (time the activity occurred), `activity_type` (`push`, `force_push`, `branch_deletion`, `branch_creation`, `pr_merge`, `merge_queue_merge`), `actor`; query parameters `direction`, `per_page`, `before`, `after`, `ref`, `actor`, `time_period`, `activity_type`. `pushed_at` appears on the repository object (`GET /repos/{owner}/{repo}`), not on activity items. **To confirm in Slice 05:** path, required permission, pagination |
| S12 | https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app | YES (fetched) | Choose the minimum permissions; webhook availability depends on permissions; REST endpoint pages state required permissions and the `X-Accepted-GitHub-Permissions` header shows them; insufficient permission gives 403; "Contents" permission is for Git access; changed permissions need approval from each installing account, otherwise the old permissions stay |
| S13 | https://docs.rs/openapi-github/latest/openapi_github/apis/repos_api/fn.repos_slash_list_activities.html | Secondary (generated from GitHub's OpenAPI description) | Activity endpoint description and parameters. Use only until S11 is re-read |
| S14 | https://developers.cloudflare.com/workers/platform/limits/ | YES (search extract of official page) | Request body limit depends on the zone plan: Free 100 MB, Pro 100 MB, Business 200 MB, Enterprise 500 MB by default; larger gives 413 |
| S15 | https://developers.cloudflare.com/cache/concepts/default-cache-behavior/ | YES (search extract of official page) | Same limits; "customers can reduce the Maximum Upload Size"; for larger uploads use smaller requests or an unproxied record |
| S16 | https://developers.cloudflare.com/support/troubleshooting/http-status-codes/4xx-client-error/error-413 | YES (search extract of official page) | HTTP 413 when the upload limit is exceeded |

## Slice 02 sources (cloned and inspected 2026-12-04; commit SHAs for pinning)
| # | URL | Verified | Used for |
|---|---|---|---|
| S17 | https://github.com/prisma/skills @ 8bc720f16102 | YES (cloned, 11 skills, MIT) | Prisma skills |
| S18 | https://github.com/supabase/agent-skills @ c9be0e931b79 | YES (cloned, MIT) | `supabase-postgres-best-practices` |
| S19 | https://github.com/vercel/next.js `skills/` @ eb34d2f0e6d0 (cloned sparse); Next.js agent docs notes: https://vercel.com/docs/agent-resources/skills and https://github.com/vercel-labs/next-skills (migration notes read from a search-index extract, not the repo) | PARTIAL | Next.js skills; Next.js 16.3+ bundled docs/AGENTS.md claim is from search extracts, not verified in the repo |
| S20 | https://github.com/vercel-labs/agent-skills @ 5a37a6329fba | YES (cloned, 9 skills) | React and web-design skills |
| S21 | https://github.com/shadcn-ui/ui `skills/` @ 9c96bbc1bbcc | YES (cloned, 2 skills, MIT) | `shadcn` |
| S22 | https://github.com/docker/skills @ ce4693b88722 and https://docs.docker.com/ai/skills/ | YES (cloned, 11 skills, Apache-2.0; docs page read via search extract) | Docker skills |
| S23 | https://github.com/antfu/skills @ 891e3274dce6 | YES (cloned, MIT) | `vitest` |
| S24 | https://github.com/microsoft/playwright @ 2b9f87849169 (`packages/playwright-core/src/tools/skills/`) | YES (cloned, Apache-2.0) | `playwright-cli` |
| S25 | https://github.com/anthropics/skills @ 6e83444fface | YES (cloned, 20 skills, Apache-2.0 files) | `frontend-design`, `webapp-testing`, `pdf` reviewed |
| S26 | https://github.com/hookdeck/webhook-skills @ 009fe0407891 | YES (cloned, MIT) | `github-webhooks` |
| S27 | https://github.com/cloudflare/skills @ 47dfc2ce969b | YES (cloned, 24 skills, Apache-2.0) | Cloudflare skills |
| S28 | https://github.com/github/awesome-copilot @ 43a11657b19a | YES (cloned, 488 skills, MIT) | `security-review` and others |
| S29 | https://github.com/trailofbits/skills @ 149d7b21f406 | YES (cloned, 99 skills, CC BY-SA 4.0) | security skills |

## Not verified (do not use as fact)
- `npx skills add ...` installer behaviour with OpenCode V2 (publishers document it; not run).
- Tailwind skills found in search (single-author repos, registry pages) were not inspected.
- Current Next.js version for the project; whether `next-dev-loop` works with it.
- Current stable version number and release date (changelog not fetched).
- Any CLI command that "installs" a third-party skill (none found in the pages above).
- Whether Cloudflare Tunnel public hostnames are subject to the S14-S16 limits (inference: yes, because they are proxied; confirm in Slice 06).
- Which repository refs update `pushed_at`.
- Behaviour of `references` loading and the `warming` page details (only config summaries read).
- Update B (2026-12-04): S16 re-read from the official page. Documented incoming limits: Free 100 MB, Pro 100 MB, Business 200 MB, Enterprise up to 5 GB (customers can adjust Maximum Upload Size per zone; below-request values cause 413). The page recommends smaller separate requests for proxied domains. This supersedes the earlier "500 MB Enterprise default" note in F-01. Limits are in MB; a 20 MiB (20,971,520 B) upload is under the 100 MB limit (Update C).

## Slice 04 sources (2026-12-04)
- S30: https://nextjs.org/blog/next-16-5 (Next.js 16.5, published 2026-12-02; no compatibility matrix with Prisma).
- S31: https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026 (16.5.0 on Dec 2; security patch on Dec 15 on the 16.5.x line).
- S32: https://github.com/prisma/orm/releases/tag/7.10.1 and https://github.com/prisma/orm/releases/tag/7.10.0 (7.10.1 latest stable; Prisma 8 RC; 7.10.x side-by-side package).
- S33: https://nextjs.org/docs/app/getting-started/installation (Node >= 20.9, TypeScript >= 5.1; page version seen 16.2). Secondary, not authoritative: makerkit.dev comparison (Prisma 8 CLI does not read schema.prisma). Not verified: Prisma 7 Node requirement, F-07 body limits.

## Slice 05 sources (fetched/verified 2026-12-04)
- S34: https://docs.github.com/en/rest/repos/repos#list-repository-activities — repository activities endpoint (`GET /repos/{owner}/{repo}/activity`); items carry `timestamp`; query params include `direction`, `per_page`, `before`, `after`, `ref`, `actor`, `time_period`, `activity_type`; response advertises `X-Accepted-GitHub-Permissions`.
- S35: https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens — "Repository activities" requires **Contents: read** (endpoint permission reference).
- S36: https://docs.github.com/en/webhooks/webhook-events-and-payloads#push — `push` event payload/fields; a GitHub App subscribing to push needs **Contents: read**; delivery headers `X-GitHub-Event`, `X-GitHub-Delivery`, `X-Hub-Signature-256`; payload cap 25 MB.
- S37: https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app — minimum permissions; Metadata:read is mandatory; permission changes need re-approval by each installation (also S12).
- S38: https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-as-a-github-app-installation — App JWT + installation access token flow; installation scope.
- S39: https://nextjs.org/docs/app/api-reference/file-conventions/route — Route Handlers: no documented built-in request-body size limit; Node runtime for filesystem/streaming; not a Server Action.
- S40: https://nextjs.org/docs/app/api-reference/file-conventions/proxy — `proxy.ts`; `experimental.proxyClientMaxBodySize` defaults to **10 MB** and silently truncates request bodies. Do not proxy uploads.
- S41: https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions — `serverActions.bodySizeLimit` applies to Server Actions only, not Route Handlers.
- S42: https://qpdf.readthedocs.io/en/stable/cli.html#option-check — `qpdf --check` exit codes: 0 = no errors/warnings, 2 = errors, 3 = warnings; `--password`/encrypted handling. Proposed validator (T-04).
- S43: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html — upload allowlist, content validation, storage outside webroot, random names, size limits.
- S44: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html — Argon2id baseline m=19,456 KiB, t=2, p=1 (T-03).
- S45: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html — opaque session IDs, Secure/HttpOnly/SameSite, idle/absolute timeouts, rotation (T-01).
- S46: https://opencode.ai/docs/permissions/ and https://opencode.ai/docs/config/ — V2 `permissions` ordered-rule array (`action`/`resource`/`effect`), last match wins; `external_directory`; shell scanner; `$schema`; `tool_output`; `compaction`.
- S47: https://www.prisma.io/docs/orm/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7 — Prisma 7 prerequisites (Node >= 20.19.0, recommended 22.x; TypeScript >= 5.4), ESM (`"type": "module"`), `prisma-client` generator with required `output`, driver adapters mandatory, `@prisma/adapter-pg` + `PrismaPg`, `prisma.config.ts`, env not auto-loaded (use `dotenv`).
- S48: https://www.prisma.io/docs/orm/overview/databases/postgresql — self-hosted PostgreSQL setup, `@prisma/adapter-pg` usage, `prisma.config.ts` datasource URL, connection-string patterns.
- S49: https://nextjs.org/docs/app/getting-started/installation — Next.js minimum Node.js 20.9, TypeScript >= 5.1, default TypeScript/Tailwind/App Router setup.

Unverified at the time of writing (do not quote as fact): exact activity refs that update the repository `pushed_at`, real GitHub App/webhook behaviour, `qpdf` behaviour against the real test corpus, Cloudflare Tunnel upload behaviour for 20 MiB.
