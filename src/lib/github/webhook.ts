import { prisma } from "@/lib/db";
import { parseGithubRepoUrl } from "./repo";
import { verifyTeamGithubRepository } from "./verify";
import { getGithubWebhookSecret } from "./config";

export type WebhookHandleResult = {
  ok: boolean;
  status: number;
  message: string;
  duplicate?: boolean;
  deliveryId?: string;
};

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function getString(obj: Record<string, unknown> | null, key: string): string | null {
  const v = obj?.[key];
  return typeof v === "string" && v ? v : null;
}

export function extractRepoFullNameFromPayload(payload: unknown): { owner: string; repo: string } | null {
  const obj = asObject(payload);
  if (!obj) return null;
  const repository = asObject(obj.repository);
  if (repository) {
    const fullName = getString(repository, "full_name");
    if (fullName && fullName.includes("/")) {
      const [owner, repo] = fullName.split("/", 2);
      if (owner && repo) return { owner, repo };
    }
    const ownerObj = asObject(repository.owner);
    const owner = getString(ownerObj, "login") ?? getString(ownerObj, "name");
    const repo = getString(repository, "name");
    if (owner && repo) return { owner, repo };
  }

  // installation_repositories / installation events may include repositories array
  const reposAdded = Array.isArray(obj.repositories_added) ? obj.repositories_added : null;
  const reposRemoved = Array.isArray(obj.repositories_removed) ? obj.repositories_removed : null;
  const first = (reposAdded?.[0] ?? reposRemoved?.[0]) as unknown;
  const firstObj = asObject(first);
  const full = getString(firstObj, "full_name");
  if (full && full.includes("/")) {
    const [owner, repo] = full.split("/", 2);
    if (owner && repo) return { owner, repo };
  }
  return null;
}

export async function findTeamIdForRepo(owner: string, repo: string): Promise<string | null> {
  // Small table scan of submissions with githubUrl is fine at hackathon scale.
  const submissions = await prisma.submission.findMany({
    where: { githubUrl: { not: null } },
    select: { teamId: true, githubUrl: true },
  });
  for (const s of submissions) {
    if (!s.githubUrl) continue;
    const parsed = parseGithubRepoUrl(s.githubUrl);
    if (parsed && parsed.owner.toLowerCase() === owner.toLowerCase() && parsed.repo.toLowerCase() === repo.toLowerCase()) {
      return s.teamId;
    }
  }
  return null;
}

export const SUPPORTED_GITHUB_EVENTS = new Set([
  "push",
  "installation",
  "installation_repositories",
  "repository",
  "ping",
  "meta",
]);

export async function handleGithubWebhook(params: {
  body: Uint8Array;
  signatureHeader: string | null;
  deliveryId: string | null;
  event: string | null;
}): Promise<WebhookHandleResult> {
  const secret = getGithubWebhookSecret();
  if (!secret) {
    return { ok: false, status: 503, message: "Webhook not configured." };
  }

  // Size guard (GitHub limit 25MB; be stricter).
  if (params.body.byteLength > 5 * 1024 * 1024) {
    return { ok: false, status: 413, message: "Payload too large." };
  }

  if (!params.deliveryId || params.deliveryId.length > 200) {
    return { ok: false, status: 400, message: "Missing delivery id." };
  }
  if (!params.event) {
    return { ok: false, status: 400, message: "Missing event type." };
  }
  if (!SUPPORTED_GITHUB_EVENTS.has(params.event)) {
    return { ok: false, status: 202, message: "Event ignored.", deliveryId: params.deliveryId };
  }

  const { verifyGithubWebhookSignature } = await import("./signature");
  const valid = verifyGithubWebhookSignature({
    secret,
    body: params.body,
    signatureHeader: params.signatureHeader,
  });
  if (!valid) {
    return { ok: false, status: 401, message: "Invalid signature." };
  }

  // Parse JSON after signature verification.
  let payload: unknown = null;
  try {
    payload = JSON.parse(Buffer.from(params.body).toString("utf8"));
  } catch {
    return { ok: false, status: 400, message: "Invalid JSON payload." };
  }

  const repoRef = extractRepoFullNameFromPayload(payload);
  const teamId = repoRef ? await findTeamIdForRepo(repoRef.owner, repoRef.repo) : null;

  // Idempotent delivery record: primary key is deliveryId.
  try {
    await prisma.githubDelivery.create({
      data: {
        deliveryId: params.deliveryId,
        teamId,
        processedAt: null,
      },
    });
  } catch (e) {
    // Duplicate delivery (unique PK) => no-op.
    const code = (e as { code?: string })?.code;
    if (code === "P2002") {
      return { ok: true, status: 200, message: "Duplicate delivery ignored.", duplicate: true, deliveryId: params.deliveryId };
    }
    throw e;
  }

  // Ping/meta events are accepted and recorded.
  if (params.event === "ping" || params.event === "meta") {
    await prisma.githubDelivery.update({ where: { deliveryId: params.deliveryId }, data: { processedAt: new Date() } }).catch(() => undefined);
    return { ok: true, status: 200, message: "Webhook received.", deliveryId: params.deliveryId };
  }

  // Process relevant events. If no matching team, still record delivery (already done).
  if (teamId) {
    try {
      await verifyTeamGithubRepository({ teamId, actorType: "system", actorId: null });
      await prisma.githubDelivery.update({ where: { deliveryId: params.deliveryId }, data: { processedAt: new Date() } }).catch(() => undefined);
    } catch {
      // Keep delivery record for reconciliation/retry; do not expose details.
      return { ok: true, status: 202, message: "Delivery recorded; processing pending.", deliveryId: params.deliveryId };
    }
  } else {
    await prisma.githubDelivery.update({ where: { deliveryId: params.deliveryId }, data: { processedAt: new Date() } }).catch(() => undefined);
  }

  return { ok: true, status: 200, message: "Webhook processed.", deliveryId: params.deliveryId };
}
