import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdminSession } from "@/lib/auth/guards";

export async function GET(request: NextRequest) {
  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  const teams = await prisma.team.findMany({
    where: q
      ? { name: { contains: q, mode: "insensitive" } }
      : undefined,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { participants: true } },
    },
  });

  return NextResponse.json({
    teams: teams.map((t) => ({
      id: t.id,
      name: t.name,
      participantCount: t._count.participants,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    })),
  });
}
