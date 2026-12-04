import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireAdminSession } from "@/lib/auth/guards";
import { logAuditEvent } from "@/lib/auth/audit";
import { getSubmissionPeriodInfo } from "@/lib/submission-period";

function parseDate(value: unknown): Date | null | undefined {
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  return d;
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminSession(request);
  if (auth instanceof NextResponse) return auth;
  const info = await getSubmissionPeriodInfo(new Date());
  return NextResponse.json({ period: info });
}

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;
  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const rec = (body ?? {}) as Record<string, unknown>;

  const opensAt = parseDate(rec.opensAt);
  const closesAt = parseDate(rec.closesAt);
  const activated = typeof rec.activated === "boolean" ? rec.activated : undefined;
  if (opensAt === undefined || closesAt === undefined || activated === undefined) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (opensAt && closesAt && opensAt >= closesAt) {
    return NextResponse.json({ error: "Closing date must be after opening date." }, { status: 400 });
  }
  if (activated && (!opensAt || !closesAt)) {
    return NextResponse.json({ error: "Configure opening and closing dates before activating the period." }, { status: 400 });
  }

  await prisma.submissionPeriod.upsert({
    where: { id: 1 },
    update: { opensAt, closesAt, activated, timezone: "Africa/Algiers", updatedBy: admin.staffId },
    create: { id: 1, opensAt, closesAt, activated, timezone: "Africa/Algiers", updatedBy: admin.staffId },
  });

  await logAuditEvent({
    actorType: "staff",
    actorId: admin.staffId,
    action: "submission_period.update",
    target: "submission_period:1",
    meta: { opensAt: opensAt?.toISOString() ?? null, closesAt: closesAt?.toISOString() ?? null, activated },
  });

  const info = await getSubmissionPeriodInfo(new Date());
  return NextResponse.json({ ok: true, period: info });
}
