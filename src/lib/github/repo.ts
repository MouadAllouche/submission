export type RepoIdentity = {
  owner: string;
  repo: string;
  canonicalUrl: string;
};

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

export function parseGithubRepoUrl(input: string): RepoIdentity | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") return null;
  // Reject credentials / suspicious ports
  if (url.username || url.password) return null;
  if (url.port && url.port !== "443" && url.port !== "80") return null;

  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0]!;
  const repoRaw = parts[1]!;
  const repo = repoRaw.endsWith(".git") ? repoRaw.slice(0, -4) : repoRaw;
  if (!OWNER_RE.test(owner) || !REPO_RE.test(repo)) return null;
  // Disallow path traversal-like names
  if (owner === "." || owner === ".." || repo === "." || repo === "..") return null;

  return {
    owner,
    repo,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
  };
}

export function sameRepo(a: RepoIdentity, b: { owner: string; repo: string }): boolean {
  return a.owner.toLowerCase() === b.owner.toLowerCase() && a.repo.toLowerCase() === b.repo.toLowerCase();
}
