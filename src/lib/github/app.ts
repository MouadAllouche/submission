import { createPrivateKey, createSign } from "node:crypto";
import type { GithubAppConfig } from "./config";

const GITHUB_API = "https://api.github.com";
const API_VERSION = "2022-11-28";

function base64url(input: Buffer | string): string {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

export function createAppJwt(config: Pick<GithubAppConfig, "appId" | "privateKeyPem">, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iat: nowSeconds - 60, // clock drift allowance
    exp: nowSeconds + 9 * 60, // max 10 minutes
    iss: config.appId,
  };
  const encoded = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  const key = createPrivateKey(config.privateKeyPem);
  const signer = createSign("RSA-SHA256");
  signer.update(encoded);
  signer.end();
  const sig = signer.sign(key);
  return `${encoded}.${base64url(sig)}`;
}

export type GithubRequestOptions = {
  method?: "GET" | "POST";
  token?: string; // installation token or JWT
  body?: unknown;
  accept?: string;
};

export async function githubApiFetch<T>(path: string, options: GithubRequestOptions = {}): Promise<{ ok: true; status: number; data: T; headers: Headers } | { ok: false; status: number; error: string; headers: Headers }> {
  const url = new URL(path, GITHUB_API);
  if (url.origin !== GITHUB_API) {
    return { ok: false, status: 400, error: "invalid_github_host", headers: new Headers() };
  }

  const headers = new Headers();
  headers.set("Accept", options.accept ?? "application/vnd.github+json");
  headers.set("X-GitHub-Api-Version", API_VERSION);
  headers.set("User-Agent", "kodikos-submission-platform");
  if (options.token) headers.set("Authorization", `Bearer ${options.token}`);
  if (options.body !== undefined) headers.set("Content-Type", "application/json");

  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, status: 0, error: "network_error", headers: new Headers() };
  }

  const contentType = res.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const msg = typeof (data as { message?: unknown } | null)?.message === "string"
      ? (data as { message: string }).message
      : `github_http_${res.status}`;
    // Never include tokens; GitHub message is safe metadata.
    return { ok: false, status: res.status, error: msg, headers: res.headers };
  }

  return { ok: true, status: res.status, data: data as T, headers: res.headers };
}

export type InstallationInfo = {
  id: number;
  accountLogin: string | null;
  accountType: string | null;
  repositorySelection: "all" | "selected" | null;
  suspendedAt: string | null;
};

export async function getRepoInstallation(config: GithubAppConfig, owner: string, repo: string): Promise<
  | { ok: true; installation: InstallationInfo }
  | { ok: false; status: number; error: string; kind: "not_installed" | "forbidden" | "not_found" | "transient" | "config" }
> {
  const jwt = createAppJwt(config);
  const res = await githubApiFetch<{
    id: number;
    account?: { login?: string; type?: string };
    repository_selection?: "all" | "selected";
    suspended_at?: string | null;
  }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/installation`, { token: jwt });

  if (!res.ok) {
    if (res.status === 404) return { ok: false, status: 404, error: res.error, kind: "not_installed" };
    if (res.status === 401 || res.status === 403) return { ok: false, status: res.status, error: res.error, kind: "forbidden" };
    return { ok: false, status: res.status, error: res.error, kind: "transient" };
  }

  return {
    ok: true,
    installation: {
      id: res.data.id,
      accountLogin: res.data.account?.login ?? null,
      accountType: res.data.account?.type ?? null,
      repositorySelection: res.data.repository_selection ?? null,
      suspendedAt: res.data.suspended_at ?? null,
    },
  };
}

export async function createInstallationAccessToken(config: GithubAppConfig, installationId: number): Promise<
  | { ok: true; token: string; expiresAt: string }
  | { ok: false; status: number; error: string }
> {
  const jwt = createAppJwt(config);
  const res = await githubApiFetch<{ token: string; expires_at: string }>(
    `/app/installations/${installationId}/access_tokens`,
    { method: "POST", token: jwt },
  );
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, token: res.data.token, expiresAt: res.data.expires_at };
}

export async function getInstallationRepositories(installationToken: string): Promise<
  | { ok: true; repositories: Array<{ id: number; fullName: string; name: string; ownerLogin: string; private: boolean; archived: boolean; pushedAt: string | null; defaultBranch: string | null }> }
  | { ok: false; status: number; error: string }
> {
  // Paginate first page (100). Enough for normal case; can be extended.
  const res = await githubApiFetch<{ repositories: Array<{ id: number; full_name: string; name: string; owner: { login: string }; private: boolean; archived: boolean; pushed_at: string | null; default_branch: string | null }> }>(
    `/installation/repositories?per_page=100`,
    { token: installationToken },
  );
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return {
    ok: true,
    repositories: (res.data.repositories ?? []).map((r) => ({
      id: r.id,
      fullName: r.full_name,
      name: r.name,
      ownerLogin: r.owner?.login ?? "",
      private: r.private,
      archived: r.archived,
      pushedAt: r.pushed_at ?? null,
      defaultBranch: r.default_branch ?? null,
    })),
  };
}
