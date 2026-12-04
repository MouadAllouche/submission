import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireAdminSession } from "@/lib/auth/guards";
import { generateTeamCode, normalizeTeamCode, teamCodeDigest } from "@/lib/auth/team-code";
import { logAuditEvent } from "@/lib/auth/audit";

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;

  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const teamId = typeof (body as { teamId?: unknown })?.teamId === "string"
    ? (body as { teamId: string }).teamId
    : "";
  if (!teamId) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { id: true },
  });
  if (!team) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const newCode = generateTeamCode();
  const digest = teamCodeDigest(normalizeTeamCode(newCode));

  await prisma.$transaction(async (tx) => {
    await tx.team.update({
      where: { id: team.id },
      data: { codeDigest: digest },
    });
    await tx.session.deleteMany({ where: { teamId: team.id } });
  });

  await logAuditEvent({
    actorType: "staff",
    actorId: admin.staffId,
    action: "team.code.reset",
    target: team.id,
    meta: { teamId: team.id },
  });

  // The new code is returned once to the admin. It is never stored in plaintext.
  return NextResponse.json({ ok: true, teamId: team.id, teamCode: newCode });
}
