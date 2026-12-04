import { NextResponse, type NextRequest } from "next/server";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireAdminSession } from "@/lib/auth/guards";
import { logAuditEvent } from "@/lib/auth/audit";
import { verifyTeamGithubRepository } from "@/lib/github/verify";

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

  const teamId = typeof (body as { teamId?: unknown })?.teamId === "string"
    ? (body as { teamId: string }).teamId
    : "";
  if (!teamId) {
    return NextResponse.json({ error: "teamId is required." }, { status: 400 });
  }

  try {
    const outcome = await verifyTeamGithubRepository({ teamId, actorType: "staff", actorId: admin.staffId, force: true });
    await logAuditEvent({
      actorType: "staff",
      actorId: admin.staffId,
      action: "github.verify.manual",
      target: teamId,
      meta: {
        teamId,
        status: outcome.status,
        reason: outcome.reason,
        repo: outcome.repo,
        installationId: outcome.installationId,
      },
    });

    return NextResponse.json({
      ok: true,
      result: {
        status: outcome.status,
        reason: outcome.reason,
        checkedAt: outcome.checkedAt,
        reviewRequired: outcome.reviewRequired,
        evidenceSummary: outcome.evidenceSummary,
      },
    });
  } catch {
    return NextResponse.json({ error: "Verification failed. Please try again." }, { status: 500 });
  }
}
