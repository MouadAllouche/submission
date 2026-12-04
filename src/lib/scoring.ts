import { prisma } from "@/lib/db";
import { logAuditEvent } from "@/lib/auth/audit";

export const SCORE_MAX: Record<"business" | "validation" | "marketing" | "technical", number> = {
  business: 50,
  validation: 5,
  marketing: 20,
  technical: 25,
};

export type ScoreCriterion = keyof typeof SCORE_MAX;

export function criteriaForRole(role: "admin" | "business" | "marketing" | "technical"): ScoreCriterion[] {
  if (role === "admin") return ["business", "validation", "marketing", "technical"];
  if (role === "business") return ["business", "validation"];
  if (role === "marketing") return ["marketing"];
  return ["technical"];
}

export function canRoleScoreCriterion(role: "admin" | "business" | "marketing" | "technical", criterion: ScoreCriterion): boolean {
  return criteriaForRole(role).includes(criterion);
}

export function validateScorePoints(criterion: ScoreCriterion, points: unknown): number | null {
  if (typeof points !== "number" || !Number.isInteger(points)) return null;
  const max = SCORE_MAX[criterion];
  if (points < 0 || points > max) return null;
  return points;
}

export function computeTotal(scores: Array<{ criterion: ScoreCriterion; points: number }>): number {
  return scores.reduce((sum, s) => sum + s.points, 0);
}

export type ScoreView = {
  criterion: ScoreCriterion;
  points: number;
  comment: string | null;
  evaluatorId: string;
  evaluatorRole: string;
  updatedAt: string;
};

export async function getScoresForTeam(teamId: string): Promise<ScoreView[]> {
  const rows = await prisma.score.findMany({
    where: { teamId },
    orderBy: { criterion: "asc" },
    select: { criterion: true, points: true, comment: true, evaluatorId: true, evaluatorRole: true, updatedAt: true },
  });
  return rows.map((r) => ({
    criterion: r.criterion as ScoreCriterion,
    points: r.points,
    comment: r.comment ?? null,
    evaluatorId: r.evaluatorId,
    evaluatorRole: r.evaluatorRole,
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function getTeamScoreBreakdown(teamId: string) {
  const scores = await getScoresForTeam(teamId);
  const by = { business: null, validation: null, marketing: null, technical: null } as Record<ScoreCriterion, ScoreView | null>;
  for (const s of scores) by[s.criterion] = s;
  const total = scores.reduce((n, s) => n + s.points, 0);
  return { scores: by, total, maxTotal: 100 };
}

export async function upsertScore(params: {
  teamId: string;
  criterion: ScoreCriterion;
  points: number;
  comment?: string | null;
  actor: { staffId: string; role: "admin" | "business" | "marketing" | "technical" };
}): Promise<{ ok: true } | { ok: false; status: 400 | 403 | 404; error: string }> {
  const { teamId, criterion, points, actor } = params;
  if (!canRoleScoreCriterion(actor.role, criterion)) {
    return { ok: false, status: 403, error: "Forbidden" };
  }
  const max = SCORE_MAX[criterion];
  if (!Number.isInteger(points) || points < 0 || points > max) {
    return { ok: false, status: 400, error: `Score must be an integer between 0 and ${max}.` };
  }

  const team = await prisma.team.findUnique({ where: { id: teamId }, select: { id: true } });
  if (!team) return { ok: false, status: 404, error: "Not found" };

  const comment = typeof params.comment === "string" ? params.comment.trim().slice(0, 1000) || null : null;
  const existing = await prisma.score.findUnique({
    where: { teamId_criterion: { teamId, criterion } },
    select: { id: true, points: true, comment: true, evaluatorId: true, evaluatorRole: true, updatedAt: true },
  });

  await prisma.score.upsert({
    where: { teamId_criterion: { teamId, criterion } },
    update: { points, comment, evaluatorId: actor.staffId, evaluatorRole: actor.role },
    create: { teamId, criterion, points, comment, evaluatorId: actor.staffId, evaluatorRole: actor.role },
  });

  await logAuditEvent({
    actorType: "staff",
    actorId: actor.staffId,
    action: existing ? (actor.role === "admin" ? "score.override" : "score.update") : (actor.role === "admin" ? "score.override_create" : "score.create"),
    target: teamId,
    meta: {
      teamId,
      criterion,
      points,
      commentPresent: !!comment,
      previous: existing ? { points: existing.points, evaluatorId: existing.evaluatorId, evaluatorRole: existing.evaluatorRole, updatedAt: existing.updatedAt.toISOString(), commentPresent: !!existing.comment } : null,
      evaluatorRole: actor.role,
    },
  });

  return { ok: true };
}

export async function getOwnScoresForRole(teamId: string, role: "admin" | "business" | "marketing" | "technical"): Promise<ScoreView[]> {
  const allowed = new Set(criteriaForRole(role));
  const scores = await getScoresForTeam(teamId);
  if (role === "admin") return scores; // admin can see all
  return scores.filter((s) => allowed.has(s.criterion));
}
