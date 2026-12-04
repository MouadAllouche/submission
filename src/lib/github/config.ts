export type GithubAppConfig = {
  appId: string;
  privateKeyPem: string;
  webhookSecret: string;
  appSlug: string | null;
};

function readEnv(name: string): string | null {
  const v = process.env[name];
  if (!v) return null;
  const trimmed = v.trim();
  return trimmed ? trimmed : null;
}

export function getGithubAppConfig(): GithubAppConfig | null {
  const appId = readEnv("GITHUB_APP_ID");
  const privateKeyRaw = readEnv("GITHUB_APP_PRIVATE_KEY");
  const webhookSecret = readEnv("GITHUB_WEBHOOK_SECRET");
  const appSlug = readEnv("GITHUB_APP_SLUG");
  if (!appId || !privateKeyRaw || !webhookSecret) return null;
  const privateKeyPem = privateKeyRaw.includes("\\n")
    ? privateKeyRaw.replace(/\\n/g, "\n")
    : privateKeyRaw;
  return { appId, privateKeyPem, webhookSecret, appSlug };
}

export function getGithubWebhookSecret(): string | null {
  return readEnv("GITHUB_WEBHOOK_SECRET");
}

export function githubAppConfigured(): boolean {
  return getGithubAppConfig() !== null;
}
