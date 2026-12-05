import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdminSession } from "@/lib/auth/guards";
import { getSubmissionPeriodInfo } from "@/lib/submission-period";
import { computeSubmissionCompleteness } from "@/lib/upload/completeness";

export async function GET(request: NextRequest) {
  const auth = await requireAdminSession(request);
  if (auth instanceof NextResponse) return auth;

  const [teamsCount, submissionRows, files, githubChecks, scores, period] = await Promise.all([
    prisma.team.count(),
    prisma.submission.findMany({ select: { teamId: true, githubUrl: true, designUrl: true } }),
    prisma.deliverableFile.findMany({ where: { status: "active" }, select: { teamId: true, kind: true } }),
    prisma.$queryRaw<Array<{ status: string; count: bigint }>>`SELECT status, COUNT(*)::bigint as count FROM github_checks gc WHERE gc.checked_at = (SELECT MAX(gc2.checked_at) FROM github_checks gc2 WHERE gc2.team_id = gc.team_id) GROUP BY status`,
    prisma.score.findMany({ select: { teamId: true, criterion: true, points: true } }),
    getSubmissionPeriodInfo(new Date()),
  ]);

  const filesByTeam = new Map<string, Set<string>>();
  for (const f of files) {
    const set = filesByTeam.get(f.teamId) ?? new Set<string>();
    set.add(f.kind);
    filesByTeam.set(f.teamId, set);
  }

  let submittedAny = 0;
  let fullySubmitted = 0; // 2 links + 2 mandatory PDFs; evidence is optional
  for (const s of submissionRows) {
    const kinds = filesByTeam.get(s.teamId) ?? new Set<string>();
    const hasAny = !!s.githubUrl || !!s.designUrl || kinds.size > 0;
    const full = computeSubmissionCompleteness({
      githubUrl: s.githubUrl,
      designUrl: s.designUrl,
      files: {
        marketing: kinds.has("marketing") ? true : null,
        business: kinds.has("business") ? true : null,
        evidence: kinds.has("evidence") ? true : null,
      },
    }).complete;
    if (hasAny) submittedAny++;
    if (full) fullySubmitted++;
  }
  // teams with files but no submission row? count them too
  for (const [teamId, kinds] of filesByTeam.entries()) {
    if (!submissionRows.find((s) => s.teamId === teamId)) {
      if (kinds.size > 0) submittedAny++;
    }
  }

  const githubStatusSummary: Record<string, number> = { pending: 0, verified: 0, post_deadline_changes: 0, inconclusive: 0, failed: 0, no_check: 0 };
  let checkedTeams = 0;
  for (const row of githubChecks) {
    githubStatusSummary[row.status] = Number(row.count);
    checkedTeams += Number(row.count);
  }
  githubStatusSummary.no_check = Math.max(0, teamsCount - checkedTeams);

  const byTeam = new Map<string, { business?: number; validation?: number; marketing?: number; technical?: number }>();
  for (const sc of scores) {
    const t = byTeam.get(sc.teamId) ?? {};
    if (sc.criterion === "business" || sc.criterion === "validation" || sc.criterion === "marketing" || sc.criterion === "technical") {
      t[sc.criterion] = sc.points;
    }
    byTeam.set(sc.teamId, t);
  }
  let fullyEvaluated = 0;
  let partiallyEvaluated = 0;
  let notEvaluated = 0;
  const totals: Array<{ teamId: string; total: number }> = [];
  for (const [teamId, t] of byTeam.entries()) {
    const vals = [t.business, t.validation, t.marketing, t.technical];
    const count = vals.filter((v) => typeof v === "number").length;
    const total = (t.business ?? 0) + (t.validation ?? 0) + (t.marketing ?? 0) + (t.technical ?? 0);
    totals.push({ teamId, total });
    if (count === 4) fullyEvaluated++;
    else if (count > 0) partiallyEvaluated++;
  }
  notEvaluated = Math.max(0, teamsCount - fullyEvaluated - partiallyEvaluated);
  const avgTotal = totals.length ? Math.round((totals.reduce((a, b) => a + b.total, 0) / totals.length) * 10) / 10 : 0;

  const teams = await prisma.team.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  const teamRows = teams.map((tm) => {
    const s = byTeam.get(tm.id) ?? {};
    const total = (s.business ?? 0) + (s.validation ?? 0) + (s.marketing ?? 0) + (s.technical ?? 0);
    const count = [s.business, s.validation, s.marketing, s.technical].filter((v) => typeof v === "number").length;
    return { id: tm.id, name: tm.name, business: s.business ?? null, validation: s.validation ?? null, marketing: s.marketing ?? null, technical: s.technical ?? null, total, scoredCount: count };
  });

  return NextResponse.json({
    overview: {
      totalTeams: teamsCount,
      submissions: { any: submittedAny, fullySubmitted, notSubmitted: Math.max(0, teamsCount - submittedAny) },
      period,
      github: githubStatusSummary,
      evaluation: { fullyEvaluated, partiallyEvaluated, notEvaluated, averageTotal: avgTotal },
      teams: teamRows,
    },
  });
}
