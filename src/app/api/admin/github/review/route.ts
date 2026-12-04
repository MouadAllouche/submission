import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireAdminSession } from "@/lib/auth/guards";
import { logAuditEvent } from "@/lib/auth/audit";

const ALLOWED = new Set(["pending", "verified", "post_deadline_changes", "inconclusive", "failed"]);

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;

  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const teamId = typeof (body as { teamId?: unknown })?.teamId === "string" ? (body as { teamId: string }).teamId : "";
  const status = typeof (body as { status?: unknown })?.status === "string" ? (body as { status: string }).status : "";
  const note = typeof (body as { note?: unknown })?.note === "string" ? (body as { note: string }).note.trim().slice(0, 500) : "";

  if (!teamId || !ALLOWED.has(status)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const team = await prisma.team.findUnique({ where: { id: teamId }, select: { id: true } });
  if (!team) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const latest = await prisma.githubCheck.findFirst({ where: { teamId }, orderBy: { checkedAt: "desc" } });
  const previousDetails = (latest?.details as Record<string, unknown> | null) ?? null;

  const check = await prisma.githubCheck.create({
    data: {
      teamId,
      status: status as "pending" | "verified" | "post_deadline_changes" | "inconclusive" | "failed",
      initialSha: latest?.initialSha ?? null,
      finalSha: latest?.finalSha ?? null,
      pushedAtSeen: latest?.pushedAtSeen ?? null,
      details: {
        ...(previousDetails ?? {}),
        review: {
          byStaffId: admin.staffId,
          at: new Date().toISOString(),
          status,
          note: note || null,
        },
        reason: note || `Admin review set status to ${status}.`,
        reviewRequired: status === "post_deadline_changes",
        evidenceSummary: note || `Admin review set status to ${status}.`,
      } as unknown as object,
    },
  });

  await logAuditEvent({
    actorType: "staff",
    actorId: admin.staffId,
    action: "github.review",
    target: teamId,
    meta: { teamId, status, note: note || null, checkId: check.id },
  });

  return NextResponse.json({ ok: true });
}
