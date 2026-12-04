import { prisma } from "@/lib/db";
import { getSubmissionPeriodInfo } from "@/lib/submission-period";
import { parseGithubRepoUrl, sameRepo } from "./repo";
import { getGithubAppConfig } from "./config";
import { getRepoInstallation, createInstallationAccessToken, getInstallationRepositories } from "./app";
import { getRepoMeta, listRepoActivityUntil, getDefaultBranchHeadSha, type ActivityItem } from "./activity";

export type VerificationStatus = "pending" | "verified" | "post_deadline_changes" | "inconclusive" | "failed";

export type VerificationOutcome = {
  status: VerificationStatus;
  reason: string;
  teamId: string;
  repoUrl: string | null;
  repo: { owner: string; repo: string } | null;
  installationId: number | null;
  defaultBranch: string | null;
  initialSha: string | null;
  finalSha: string | null;
  checkedAt: string;
  closingAt: string | null;
  postDeadlineActivity: Array<Pick<ActivityItem, "id" | "timestamp" | "activityType" | "ref" | "before" | "after" | "actorLogin">>;
  evidenceSummary: string;
  reviewRequired: boolean;
  apiErrors: string[];
};

function nowIso() {
  return new Date().toISOString();
}

function toIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function isoAfter(a: string, b: string): boolean {
  return new Date(a).getTime() > new Date(b).getTime();
}

function isoLte(a: string, b: string): boolean {
  return new Date(a).getTime() <= new Date(b).getTime();
}

export function classifyActivityAgainstClosing(items: ActivityItem[], closesAtIso: string): {
  postDeadline: ActivityItem[];
  beforeOrAtDeadline: ActivityItem[];
  invalidTimestamps: ActivityItem[];
} {
  const postDeadline: ActivityItem[] = [];
  const beforeOrAtDeadline: ActivityItem[] = [];
  const invalidTimestamps: ActivityItem[] = [];
  for (const item of items) {
    const ts = toIso(item.timestamp);
    if (!ts) {
      invalidTimestamps.push(item);
      continue;
    }
    if (isoAfter(ts, closesAtIso)) postDeadline.push(item);
    else if (isoLte(ts, closesAtIso)) beforeOrAtDeadline.push(item);
    else invalidTimestamps.push(item);
  }
  return { postDeadline, beforeOrAtDeadline, invalidTimestamps };
}

export function summarizeOutcome(outcome: Pick<VerificationOutcome, "status" | "reason" | "postDeadlineActivity" | "apiErrors">): string {
  const parts = [outcome.reason];
  if (outcome.postDeadlineActivity.length > 0) {
    parts.push(`${outcome.postDeadlineActivity.length} post-deadline activity item(s) detected.`);
  }
  if (outcome.apiErrors.length > 0) {
    parts.push(`API issues: ${outcome.apiErrors.join("; ")}`);
  }
  return parts.join(" ");
}

async function getLatestCheck(teamId: string) {
  return prisma.githubCheck.findFirst({
    where: { teamId },
    orderBy: { checkedAt: "desc" },
  });
}

export async function recordGithubCheck(outcome: VerificationOutcome): Promise<void> {
  await prisma.githubCheck.create({
    data: {
      teamId: outcome.teamId,
      status: outcome.status,
      initialSha: outcome.initialSha,
      finalSha: outcome.finalSha,
      // pushedAtSeen stores a relevant activity timestamp when available (informational/evidence pointer).
      pushedAtSeen: outcome.postDeadlineActivity[0]?.timestamp ? new Date(outcome.postDeadlineActivity[0].timestamp) : null,
      details: {
        reason: outcome.reason,
        repoUrl: outcome.repoUrl,
        repo: outcome.repo,
        installationId: outcome.installationId,
        defaultBranch: outcome.defaultBranch,
        closingAt: outcome.closingAt,
        checkedAt: outcome.checkedAt,
        postDeadlineActivity: outcome.postDeadlineActivity,
        apiErrors: outcome.apiErrors,
        reviewRequired: outcome.reviewRequired,
        evidenceSummary: outcome.evidenceSummary,
      } as unknown as object,
    },
  });
}

async function resolveSubmission(teamId: string) {
  return prisma.submission.findUnique({
    where: { teamId },
    select: { teamId: true, githubUrl: true, updatedAt: true },
  });
}

export async function verifyTeamGithubRepository(params: {
  teamId: string;
  actorType?: "staff" | "system";
  actorId?: string | null;
  force?: boolean;
  closingAtOverride?: Date | null;
}): Promise<VerificationOutcome> {
  const checkedAt = nowIso();
  const submission = await resolveSubmission(params.teamId);
  const repoUrl = submission?.githubUrl ?? null;
  const previous = await getLatestCheck(params.teamId);
  const previousDetails = (previous?.details as Record<string, unknown> | null) ?? null;

  const base: Omit<VerificationOutcome, "status" | "reason" | "evidenceSummary" | "reviewRequired" | "postDeadlineActivity" | "apiErrors"> = {
    teamId: params.teamId,
    repoUrl,
    repo: null,
    installationId: null,
    defaultBranch: null,
    initialSha: previous?.initialSha ?? null,
    finalSha: previous?.finalSha ?? null,
    checkedAt,
    closingAt: null,
  };

  const finish = async (partial: Partial<VerificationOutcome> & Pick<VerificationOutcome, "status" | "reason">) => {
    const outcome: VerificationOutcome = {
      ...base,
      postDeadlineActivity: [],
      apiErrors: [],
      reviewRequired: partial.status === "post_deadline_changes",
      evidenceSummary: "",
      ...partial,
    };
    // Preserve informational initial SHA from earlier verified snapshot if present.
    if (!outcome.initialSha && typeof previousDetails?.initialSha === "string") {
      outcome.initialSha = previousDetails.initialSha;
    }
    outcome.evidenceSummary = summarizeOutcome(outcome);
    await recordGithubCheck(outcome);
    return outcome;
  };

  if (!repoUrl) {
    return finish({ status: "pending", reason: "No GitHub repository URL has been submitted." });
  }

  const repo = parseGithubRepoUrl(repoUrl);
  if (!repo) {
    return finish({
      status: "failed",
      reason: "The stored GitHub repository URL is invalid.",
      repoUrl,
    });
  }

  const config = getGithubAppConfig();
  if (!config) {
    return finish({
      status: "inconclusive",
      reason: "GitHub App is not configured on the server.",
      repo,
    });
  }

  const period = await getSubmissionPeriodInfo(new Date());
  const closingAt = params.closingAtOverride ?? period.closesAt ?? null;
  const closingAtIso = closingAt ? closingAt.toISOString() : null;

  // Installation lookup.
  const installation = await getRepoInstallation(config, repo.owner, repo.repo);
  if (!installation.ok) {
    if (installation.kind === "not_installed") {
      return finish({
        status: "inconclusive",
        reason: "GitHub App is not installed on the submitted repository (or access is not granted).",
        repo,
        closingAt: closingAtIso,
        apiErrors: [`installation_lookup:${installation.status}`],
      });
    }
    if (installation.kind === "forbidden" || installation.kind === "transient" || installation.kind === "config") {
      return finish({
        status: "inconclusive",
        reason: "Could not confirm GitHub App installation due to a GitHub API/permission error.",
        repo,
        closingAt: closingAtIso,
        apiErrors: [`installation_lookup:${installation.status}:${installation.error}`],
      });
    }
    return finish({
      status: "inconclusive",
      reason: "Could not confirm GitHub App installation.",
      repo,
      closingAt: closingAtIso,
      apiErrors: [`installation_lookup:${installation.status}:${installation.error}`],
    });
  }

  if (installation.installation.suspendedAt) {
    return finish({
      status: "inconclusive",
      reason: "GitHub App installation is suspended.",
      repo,
      installationId: installation.installation.id,
      closingAt: closingAtIso,
    });
  }

  const tokenRes = await createInstallationAccessToken(config, installation.installation.id);
  if (!tokenRes.ok) {
    return finish({
      status: "inconclusive",
      reason: "Could not create a GitHub installation access token.",
      repo,
      installationId: installation.installation.id,
      closingAt: closingAtIso,
      apiErrors: [`installation_token:${tokenRes.status}:${tokenRes.error}`],
    });
  }

  // Confirm repository is included in installation access (especially for "selected" repositories).
  const reposRes = await getInstallationRepositories(tokenRes.token);
  if (!reposRes.ok) {
    return finish({
      status: "inconclusive",
      reason: "Could not list repositories accessible to the GitHub App installation.",
      repo,
      installationId: installation.installation.id,
      closingAt: closingAtIso,
      apiErrors: [`installation_repos:${reposRes.status}:${reposRes.error}`],
    });
  }

  const matched = reposRes.repositories.find((r) => sameRepo(repo, { owner: r.ownerLogin, repo: r.name }));
  if (!matched) {
    return finish({
      status: "inconclusive",
      reason: "The GitHub App installation does not include the submitted repository.",
      repo,
      installationId: installation.installation.id,
      closingAt: closingAtIso,
      apiErrors: ["repository_not_in_installation"],
    });
  }

  // Repository metadata.
  const metaRes = await getRepoMeta(tokenRes.token, repo.owner, repo.repo);
  if (!metaRes.ok) {
    if (metaRes.status === 404) {
      return finish({
        status: "failed",
        reason: "The submitted repository was not found or is not accessible through the GitHub App installation.",
        repo,
        installationId: installation.installation.id,
        closingAt: closingAtIso,
        apiErrors: [`repo_meta:${metaRes.status}:${metaRes.error}`],
      });
    }
    return finish({
      status: "inconclusive",
      reason: "Could not read repository metadata from GitHub.",
      repo,
      installationId: installation.installation.id,
      closingAt: closingAtIso,
      apiErrors: [`repo_meta:${metaRes.status}:${metaRes.error}`],
    });
  }

  const meta = metaRes.data;
  const actualRepo = { owner: meta.owner.login, repo: meta.name };
  if (!sameRepo(repo, actualRepo)) {
    return finish({
      status: "inconclusive",
      reason: "Repository identity does not match the submitted repository.",
      repo,
      installationId: installation.installation.id,
      defaultBranch: meta.default_branch ?? null,
      closingAt: closingAtIso,
      apiErrors: ["repo_identity_mismatch"],
    });
  }

  const defaultBranch = meta.default_branch ?? null;
  let headSha: string | null = null;
  if (defaultBranch) {
    const head = await getDefaultBranchHeadSha(tokenRes.token, repo.owner, repo.repo, defaultBranch);
    if (head.ok) {
      headSha = head.sha;
    } else {
      // Head lookup failure is inconclusive for a final decision after closing; before closing we still record metadata.
      // We'll continue but mark as inconclusive if closing evaluation is needed.
    }
  }

  // If there is no closing time or we are before closing, record an informational snapshot.
  const initialSha = previous?.initialSha ?? headSha;
  if (!closingAtIso) {
    return finish({
      status: "inconclusive",
      reason: "Submission closing time is not configured; cannot evaluate post-deadline activity.",
      repo,
      installationId: installation.installation.id,
      defaultBranch,
      initialSha,
      finalSha: headSha,
      closingAt: null,
    });
  }

  const now = new Date();
  const closingAtDate = closingAt as Date; // closingAtIso is non-null here
  const beforeClosing = now.getTime() <= closingAtDate.getTime();

  // Fetch activity around closing. Use a safe margin before closing.
  const marginMs = 7 * 24 * 60 * 60 * 1000;
  const olderThanIso = new Date(closingAtDate.getTime() - marginMs).toISOString();
  const activityRes = await listRepoActivityUntil(tokenRes.token, repo.owner, repo.repo, {
    perPage: 100,
    maxPages: 5,
    olderThanIso,
  });
  if (!activityRes.ok) {
    return finish({
      status: "inconclusive",
      reason: "Could not read repository activity from GitHub.",
      repo,
      installationId: installation.installation.id,
      defaultBranch,
      initialSha,
      finalSha: headSha,
      closingAt: closingAtIso,
      apiErrors: [`activity:${activityRes.status}:${activityRes.error}`],
    });
  }

  const classification = classifyActivityAgainstClosing(activityRes.items, closingAtIso);
  const postDeadline = classification.postDeadline.filter((i) => {
    // push/force_push/branch_creation etc. are evidence of repository changes. We include all post-deadline
    // activity items as evidence and let admin review details; this avoids missing a relevant type.
    return !!i.timestamp;
  });

  if (classification.invalidTimestamps.length > 0) {
    return finish({
      status: "inconclusive",
      reason: "Repository activity contains missing or invalid timestamps.",
      repo,
      installationId: installation.installation.id,
      defaultBranch,
      initialSha,
      finalSha: headSha,
      closingAt: closingAtIso,
      postDeadlineActivity: postDeadline.map((p) => ({ id: p.id, timestamp: p.timestamp, activityType: p.activityType, ref: p.ref, before: p.before, after: p.after, actorLogin: p.actorLogin })),
      apiErrors: ["invalid_activity_timestamps"],
    });
  }

  if (postDeadline.length > 0) {
    return finish({
      status: "post_deadline_changes",
      reason: "Repository activity after the submission closing time was detected.",
      repo,
      installationId: installation.installation.id,
      defaultBranch,
      initialSha,
      finalSha: headSha,
      closingAt: closingAtIso,
      postDeadlineActivity: postDeadline.map((p) => ({ id: p.id, timestamp: p.timestamp, activityType: p.activityType, ref: p.ref, before: p.before, after: p.after, actorLogin: p.actorLogin })),
      reviewRequired: true,
    });
  }

  // Cross-check with repository metadata pushed_at (corroboration only; not per-push evidence).
  const pushedAtIso = toIso(meta.pushed_at);
  if (pushedAtIso && isoAfter(pushedAtIso, closingAtIso)) {
    return finish({
      status: "inconclusive",
      reason: "Repository metadata indicates a push after closing, but activity evidence is incomplete or conflicting. Manual review required.",
      repo,
      installationId: installation.installation.id,
      defaultBranch,
      initialSha,
      finalSha: headSha,
      closingAt: closingAtIso,
      apiErrors: ["pushed_at_after_closing_without_matching_activity"],
    });
  }

  // No post-deadline activity. If still before closing, this is only informational.
  if (beforeClosing) {
    return finish({
      status: "pending",
      reason: "Repository is accessible and no post-deadline activity was found. Final verification runs at/after closing.",
      repo,
      installationId: installation.installation.id,
      defaultBranch,
      initialSha,
      finalSha: headSha,
      closingAt: closingAtIso,
    });
  }

  // After closing and no post-deadline activity seen in the checked window.
  return finish({
    status: "verified",
    reason: "No repository activity after the submission closing time was detected in the checked activity window.",
    repo,
    installationId: installation.installation.id,
    defaultBranch,
    initialSha,
    finalSha: headSha,
    closingAt: closingAtIso,
  });
}

export async function getLatestGithubCheckForTeam(teamId: string) {
  return prisma.githubCheck.findFirst({ where: { teamId }, orderBy: { checkedAt: "desc" } });
}
