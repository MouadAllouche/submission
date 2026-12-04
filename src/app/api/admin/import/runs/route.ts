import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdminSession } from "@/lib/auth/guards";

export async function GET(request: NextRequest) {
  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  const runs = await prisma.importRun.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      fileSha256: true,
      counts: true,
      createdAt: true,
      admin: { select: { id: true, name: true, email: true } },
    },
  });

  return NextResponse.json({ runs });
}
