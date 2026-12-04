import { prisma } from "@/lib/db";
import { parseGithubRepoUrl } from "@/lib/github/repo";

export type MentorRole = "business" | "marketing" | "technical";

type TeamBase = {
  id: string;
  name: string;
  updatedAt: string;
  submission: {
    githubUrl: string | null;
    designUrl: string | null;
    updatedAt: string | null;
  } | null;
  files: {
    marketing: { id: string; originalFilename: string; sizeBytes: number; uploadedAt: string } | null;
    business: { id: string; originalFilename: string; sizeBytes: number; uploadedAt: string } | null;
    evidence: { id: string; originalFilename: string; sizeBytes: number; uploadedAt: string } | null;
  };
  github: {
    repo: { owner: string; repo: string; canonicalUrl: string } | null;
    latest: {
      status: string;
      checkedAt: string;
      initialSha: string | null;
      finalSha: string | null;
      reason: string | null;
      evidenceSummary: string | null;
      defaultBranch: string | null;
      installationId: number | null;
      postDeadlineActivity: Array<{ id: number; timestamp: string; activityType: string; ref: string | null; before: string | null; after: string | null; actorLogin: string | null }>;
    } | null;
  };
};

export type MentorTeamListItem = {
  id: string;
  name: string;
  submissionUpdatedAt: string | null;
  hasSubmission: boolean;
  // role-specific fields added conditionally
  designUrl?: string | null;
  marketingFile?: TeamBase["files"]["marketing"];
  businessFile?: TeamBase["files"]["business"];
  evidenceFile?: TeamBase["files"]["evidence"];
  githubUrl?: string | null;
  githubRepo?: TeamBase["github"]["repo"];
  githubStatus?: string | null;
  githubLastCheckedAt?: string | null;
};

export type MentorTeamDetail = MentorTeamListItem & {
  github?: TeamBase["github"];
};

async function loadTeamBase(teamId?: string): Promise<TeamBase[]> {
  const teams = await prisma.team.findMany({
    where: teamId ? { id: teamId } : undefined,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      updatedAt: true,
      submission: { select: { githubUrl: true, designUrl: true, updatedAt: true } },
      deliverableFiles: {
        where: { status: "active" },
        select: { id: true, kind: true, originalFilename: true, sizeBytes: true, uploadedAt: true },
      },
      githubChecks: {
        orderBy: { checkedAt: "desc" },
        take: 1,
        select: { status: true, checkedAt: true, initialSha: true, finalSha: true, details: true },
      },
    },
  });

  return teams.map((t) => {
    const fileByKind = { marketing: null, business: null, evidence: null } as TeamBase["files"];
    for (const f of t.deliverableFiles) {
      const kind = f.kind as keyof TeamBase["files"];
      if (!fileByKind[kind]) {
        fileByKind[kind] = {
          id: f.id,
          originalFilename: f.originalFilename,
          sizeBytes: Number(f.sizeBytes),
          uploadedAt: f.uploadedAt.toISOString(),
        };
      }
    }
    const latest = t.githubChecks[0] ?? null;
    const details = (latest?.details as Record<string, unknown> | null) ?? null;
    const repoFromUrl = t.submission?.githubUrl ? parseGithubRepoUrl(t.submission.githubUrl) : null;
    const repoDetails = (details?.repo as { owner?: string; repo?: string } | null) ?? null;
    const repo = repoDetails?.owner && repoDetails?.repo
      ? { owner: repoDetails.owner, repo: repoDetails.repo, canonicalUrl: `https://github.com/${repoDetails.owner}/${repoDetails.repo}` }
      : repoFromUrl;
    return {
      id: t.id,
      name: t.name,
      updatedAt: t.updatedAt.toISOString(),
      submission: t.submission ? {
        githubUrl: t.submission.githubUrl ?? null,
        designUrl: t.submission.designUrl ?? null,
        updatedAt: t.submission.updatedAt?.toISOString() ?? null,
      } : null,
      files: fileByKind,
      github: {
        repo,
        latest: latest ? {
          status: latest.status,
          checkedAt: latest.checkedAt.toISOString(),
          initialSha: latest.initialSha ?? null,
          finalSha: latest.finalSha ?? null,
          reason: typeof details?.reason === "string" ? details.reason : null,
          evidenceSummary: typeof details?.evidenceSummary === "string" ? details.evidenceSummary : null,
          defaultBranch: typeof details?.defaultBranch === "string" ? details.defaultBranch : null,
          installationId: typeof details?.installationId === "number" ? details.installationId : null,
          postDeadlineActivity: Array.isArray(details?.postDeadlineActivity)
            ? (details.postDeadlineActivity as Array<Record<string, unknown>>).map((a) => ({
                id: typeof a.id === "number" ? a.id : 0,
                timestamp: typeof a.timestamp === "string" ? a.timestamp : "",
                activityType: typeof a.activityType === "string" ? a.activityType : "",
                ref: typeof a.ref === "string" ? a.ref : null,
                before: typeof a.before === "string" ? a.before : null,
                after: typeof a.after === "string" ? a.after : null,
                actorLogin: typeof a.actorLogin === "string" ? a.actorLogin : null,
              }))
            : [],
        } : null,
      },
    };
  });
}

function projectForRole(team: TeamBase, role: MentorRole): MentorTeamListItem {
  const base = {
    id: team.id,
    name: team.name,
    submissionUpdatedAt: team.submission?.updatedAt ?? null,
    hasSubmission: !!(team.submission?.githubUrl || team.submission?.designUrl || team.files.marketing || team.files.business || team.files.evidence),
  };

  if (role === "business") {
    return { ...base, businessFile: team.files.business, evidenceFile: team.files.evidence };
  }
  if (role === "marketing") {
    return { ...base, designUrl: team.submission?.designUrl ?? null, marketingFile: team.files.marketing };
  }
  // technical
  return {
    ...base,
    githubUrl: team.submission?.githubUrl ?? null,
    githubRepo: team.github.repo,
    githubStatus: team.github.latest?.status ?? "pending",
    githubLastCheckedAt: team.github.latest?.checkedAt ?? null,
  };
}

export async function listMentorTeams(role: MentorRole, search?: string): Promise<MentorTeamListItem[]> {
  const teams = await loadTeamBase();
  const q = (search ?? "").trim().toLowerCase();
  const filtered = q ? teams.filter((t) => t.name.toLowerCase().includes(q)) : teams;
  return filtered.map((t) => projectForRole(t, role));
}

export async function getMentorTeamDetail(role: MentorRole, teamId: string): Promise<MentorTeamDetail | null> {
  const teams = await loadTeamBase(teamId);
  const team = teams[0];
  if (!team) return null;
  const item = projectForRole(team, role);
  if (role === "technical") {
    return { ...item, github: team.github };
  }
  // include timestamps relevant to role (already in projection)
  return item;
}
