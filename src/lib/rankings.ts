import { prisma } from "@/lib/db";
import { logAuditEvent } from "@/lib/auth/audit";

export type PublicRankingRow = {
  rank: number;
  teamName: string;
  business: number;
  validation: number;
  marketing: number;
  technical: number;
  total: number;
};

export type RankingPublicationState = {
  published: boolean;
  publishedAt: string | null;
};

const MAX = { business: 50, validation: 5, marketing: 20, technical: 25 } as const;

function clampScore(value: number | undefined, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value)) return 0;
  if (value < 0) return 0;
  if (value > max) return max;
  return value;
}

export function computeCompetitionRanks<T extends { total: number }>(rows: T[]): Array<T & { rank: number }> {
  // rows must already be sorted desc by total
  let lastTotal: number | null = null;
  let lastRank = 0;
  return rows.map((row, index) => {
    const position = index + 1;
    const rank = lastTotal !== null && row.total === lastTotal ? lastRank : position;
    lastTotal = row.total;
    lastRank = rank;
    return { ...row, rank };
  });
}

export async function getRankingPublicationState(): Promise<RankingPublicationState> {
  const row = await prisma.rankingPublication.findUnique({ where: { id: 1 }, select: { published: true, publishedAt: true } });
  return { published: row?.published ?? false, publishedAt: row?.publishedAt?.toISOString() ?? null };
}

export async function getPublicLeaderboard(): Promise<PublicRankingRow[]> {
  const [teams, scores] = await Promise.all([
    prisma.team.findMany({ select: { id: true, name: true } }),
    prisma.score.findMany({ select: { teamId: true, criterion: true, points: true } }),
  ]);

  const byTeam = new Map<string, { business?: number; validation?: number; marketing?: number; technical?: number }>();
  for (const s of scores) {
    const entry = byTeam.get(s.teamId) ?? {};
    if (s.criterion === "business" || s.criterion === "validation" || s.criterion === "marketing" || s.criterion === "technical") {
      entry[s.criterion] = s.points;
    }
    byTeam.set(s.teamId, entry);
  }

  const rows = teams.map((team) => {
    const s = byTeam.get(team.id) ?? {};
    const business = clampScore(s.business, MAX.business);
    const validation = clampScore(s.validation, MAX.validation);
    const marketing = clampScore(s.marketing, MAX.marketing);
    const technical = clampScore(s.technical, MAX.technical);
    const total = business + validation + marketing + technical;
    return { teamName: team.name, business, validation, marketing, technical, total };
  });

  rows.sort((a, b) => b.total - a.total || a.teamName.localeCompare(b.teamName));
  return computeCompetitionRanks(rows).map(({ rank, teamName, business, validation, marketing, technical, total }) => ({
    rank, teamName, business, validation, marketing, technical, total,
  }));
}

export async function setRankingPublication(params: {
  published: boolean;
  adminStaffId: string;
}): Promise<RankingPublicationState> {
  const now = new Date();
  const row = await prisma.rankingPublication.upsert({
    where: { id: 1 },
    update: {
      published: params.published,
      publishedAt: params.published ? now : null,
      publishedBy: params.adminStaffId,
    },
    create: {
      id: 1,
      published: params.published,
      publishedAt: params.published ? now : null,
      publishedBy: params.adminStaffId,
    },
    select: { published: true, publishedAt: true },
  });

  await logAuditEvent({
    actorType: "staff",
    actorId: params.adminStaffId,
    action: params.published ? "ranking.publish" : "ranking.unpublish",
    target: "ranking_publication:1",
    meta: { published: row.published },
  });

  return { published: row.published, publishedAt: row.publishedAt?.toISOString() ?? null };
}
