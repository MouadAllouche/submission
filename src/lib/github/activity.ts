import { githubApiFetch } from "./app";

export type RepoMeta = {
  id: number;
  fullName: string;
  ownerLogin: string;
  name: string;
  private: boolean;
  archived: boolean;
  defaultBranch: string | null;
  pushedAt: string | null;
  htmlUrl: string;
};

export async function getRepoMeta(installationToken: string, owner: string, repo: string) {
  return githubApiFetch<{
    id: number;
    full_name: string;
    name: string;
    private: boolean;
    archived: boolean;
    default_branch: string;
    pushed_at: string | null;
    html_url: string;
    owner: { login: string };
  }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { token: installationToken });
}

export type ActivityItem = {
  id: number;
  before: string | null;
  after: string | null;
  ref: string | null;
  timestamp: string;
  activityType: string;
  actorLogin: string | null;
};

function parseLinkNext(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  // Format: <https://api.github.com/...>; rel="next", ...
  for (const part of linkHeader.split(",")) {
    const m = part.match(/<([^>]+)>\s*;\s*rel="next"/);
    if (m?.[1]) return m[1];
  }
  return null;
}

function toActivityItems(data: Array<{
  id: number;
  before?: string | null;
  after?: string | null;
  ref?: string | null;
  timestamp: string;
  activity_type: string;
  actor?: { login?: string | null } | null;
}>): ActivityItem[] {
  return (data ?? []).map((i) => ({
    id: i.id,
    before: i.before ?? null,
    after: i.after ?? null,
    ref: i.ref ?? null,
    timestamp: i.timestamp,
    activityType: i.activity_type,
    actorLogin: i.actor?.login ?? null,
  }));
}

export async function listRepoActivity(
  installationToken: string,
  owner: string,
  repo: string,
  params: { perPage?: number; timePeriod?: string; activityType?: string } = {},
): Promise<
  | { ok: true; items: ActivityItem[] }
  | { ok: false; status: number; error: string }
> {
  const qs = new URLSearchParams();
  qs.set("per_page", String(Math.min(100, Math.max(1, params.perPage ?? 100))));
  if (params.timePeriod) qs.set("time_period", params.timePeriod);
  if (params.activityType) qs.set("activity_type", params.activityType);

  const res = await githubApiFetch<Array<{
    id: number;
    before?: string | null;
    after?: string | null;
    ref?: string | null;
    timestamp: string;
    activity_type: string;
    actor?: { login?: string | null } | null;
  }>>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/activity?${qs.toString()}`, { token: installationToken });

  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, items: toActivityItems(res.data ?? []) };
}

/**
 * Fetch activity pages until we've seen items older than `olderThanIso` or reach maxPages.
 * Uses Link: rel="next" when present (cursor-based pagination as returned by GitHub).
 */
export async function listRepoActivityUntil(
  installationToken: string,
  owner: string,
  repo: string,
  options: { olderThanIso: string; maxPages?: number; perPage?: number } ,
): Promise<
  | { ok: true; items: ActivityItem[]; pagesFetched: number }
  | { ok: false; status: number; error: string; pagesFetched: number }
> {
  const maxPages = options.maxPages ?? 5;
  const perPage = options.perPage ?? 100;
  let pagesFetched = 0;
  let nextPath: string | null = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/activity?${new URLSearchParams({ per_page: String(perPage) }).toString()}`;
  const items: ActivityItem[] = [];

  while (nextPath && pagesFetched < maxPages) {
    const res = await githubApiFetch<Array<{
      id: number;
      before?: string | null;
      after?: string | null;
      ref?: string | null;
      timestamp: string;
      activity_type: string;
      actor?: { login?: string | null } | null;
    }>>(nextPath, { token: installationToken });
    pagesFetched++;
    if (!res.ok) return { ok: false, status: res.status, error: res.error, pagesFetched };

    const pageItems = toActivityItems(res.data ?? []);
    items.push(...pageItems);

    if (pageItems.length === 0) break;
    // Items are returned most-recent-first by default; stop when oldest on page is older than cutoff.
    const oldest = pageItems[pageItems.length - 1]!;
    const oldestTs = new Date(oldest.timestamp).getTime();
    const cutoff = new Date(options.olderThanIso).getTime();
    if (!Number.isFinite(oldestTs) || oldestTs <= cutoff) break;

    const linkNext = parseLinkNext(res.headers.get("link"));
    if (!linkNext) break;
    // Safety: only follow api.github.com links.
    try {
      const nextUrl = new URL(linkNext);
      if (nextUrl.origin !== "https://api.github.com") break;
      nextPath = nextUrl.pathname + nextUrl.search;
    } catch {
      break;
    }
  }

  return { ok: true, items, pagesFetched };
}

export async function getDefaultBranchHeadSha(installationToken: string, owner: string, repo: string, branch: string): Promise<
  | { ok: true; sha: string | null }
  | { ok: false; status: number; error: string }
> {
  // Use commits endpoint for the branch head (Contents read is sufficient).
  const res = await githubApiFetch<{ sha: string }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(branch)}?per_page=1`,
    { token: installationToken },
  );
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, sha: res.data?.sha ?? null };
}
