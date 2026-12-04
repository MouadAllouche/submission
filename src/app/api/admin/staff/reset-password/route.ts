import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireAdminSession } from "@/lib/auth/guards";
import { logAuditEvent } from "@/lib/auth/audit";
import { hashPassword } from "@/lib/auth/password";
import { randomBytes } from "node:crypto";
import { revokeStaffSessions } from "@/lib/auth/session";

function genPassword(): string { return randomBytes(12).toString("base64url"); }

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;
  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const staffId = typeof (body as { staffId?: unknown })?.staffId === "string" ? (body as { staffId: string }).staffId : "";
  if (!staffId) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const user = await prisma.staffUser.findUnique({ where: { id: staffId }, select: { id: true, email: true } });
  if (!user) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const password = genPassword();
  const passwordHash = await hashPassword(password);
  await prisma.staffUser.update({ where: { id: staffId }, data: { passwordHash } });
  await revokeStaffSessions(staffId).catch(() => undefined);

  await logAuditEvent({
    actorType: "staff",
    actorId: admin.staffId,
    action: "staff.password_reset",
    target: staffId,
    meta: { staffId, email: user.email },
  });

  return NextResponse.json({ ok: true, staffId, temporaryPassword: password });
}
