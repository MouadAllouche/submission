import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdminSession } from "@/lib/auth/guards";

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
    },
  });

  if (!team) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ team });
}
