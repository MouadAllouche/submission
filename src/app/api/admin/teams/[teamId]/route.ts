import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdminSession } from "@/lib/auth/guards";
import { parseGithubRepoUrl } from "@/lib/github/repo";
import { getTeamScoreBreakdown } from "@/lib/scoring";
import { getTeamSubmissionStatus } from "@/lib/upload/submission-service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ teamId: string }> },
) {
  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  const { teamId } = await context.params;
  if (!teamId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      name: true,
      createdAt: true,
      updatedAt: true,
      participants: {
        orderBy: [{ familyName: "asc" }, { firstName: "asc" }],
        select: {
          id: true,
          registrationId: true,
          firstName: true,
          familyName: true,
          checkinStatusRaw: true,
          checkinAtRaw: true,
          checkinMethodRaw: true,
        },
      },
      submission: { select: { githubUrl: true, designUrl: true, updatedAt: true } },
      githubChecks: {
        orderBy: { checkedAt: "desc" },
        take: 10,
        select: {
          id: true,
          status: true,
          initialSha: true,
          finalSha: true,
          pushedAtSeen: true,
          details: true,
          checkedAt: true,
        },
      },
    },
  });

  if (!team) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const latest = team.githubChecks[0] ?? null;
  const githubUrl = team.submission?.githubUrl ?? null;
  const repo = githubUrl ? parseGithubRepoUrl(githubUrl) : null;
  const appSlug = process.env.GITHUB_APP_SLUG?.trim() || null;
  const [scoreBreakdown, submissionStatus] = await Promise.all([
    getTeamScoreBreakdown(team.id),
    getTeamSubmissionStatus(team.id),
  ]);

  return NextResponse.json({
    team: {
      ...team,
      scoreBreakdown,
      deliverableFiles: submissionStatus.files,
      completeness: submissionStatus.completeness,
      github: {
        githubUrl,
        repo,
        installationUrl: appSlug ? `https://github.com/apps/${appSlug}/installations/new` : null,
        latest: latest
          ? {
              ...latest,
              checkedAt: latest.checkedAt.toISOString(),
              pushedAtSeen: latest.pushedAtSeen?.toISOString() ?? null,
            }
          : null,
        history: team.githubChecks.map((c) => ({
          ...c,
          checkedAt: c.checkedAt.toISOString(),
          pushedAtSeen: c.pushedAtSeen?.toISOString() ?? null,
        })),
      },
    },
  });
}
