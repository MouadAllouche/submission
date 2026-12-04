import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireAdminSession } from "@/lib/auth/guards";
import { logAuditEvent } from "@/lib/auth/audit";
import { hashPassword } from "@/lib/auth/password";
import { randomBytes } from "node:crypto";

const ALLOWED_ROLES = new Set(["business", "marketing", "technical"]);

function genPassword(): string {
  // 16 chars url-safe-ish, no secrets logged
  return randomBytes(12).toString("base64url");
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminSession(request);
  if (auth instanceof NextResponse) return auth;

  const staff = await prisma.staffUser.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: { id: true, email: true, name: true, role: true, active: true, createdAt: true, updatedAt: true },
  });
  return NextResponse.json({ staff });
}

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;
  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const rec = (body ?? {}) as Record<string, unknown>;
  const email = typeof rec.email === "string" ? rec.email.trim().toLowerCase() : "";
  const name = typeof rec.name === "string" ? rec.name.trim() : "";
  const role = typeof rec.role === "string" && ALLOWED_ROLES.has(rec.role) ? rec.role : "";
  if (!email || !name || !role) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const existing = await prisma.staffUser.findUnique({ where: { email }, select: { id: true } });
  if (existing) return NextResponse.json({ error: "A staff account with this email already exists." }, { status: 409 });

  const password = genPassword();
  const passwordHash = await hashPassword(password);
  const user = await prisma.staffUser.create({
    data: { email, name, role: role as "admin"|"business"|"marketing"|"technical", active: true, passwordHash },
    select: { id: true, email: true, name: true, role: true, active: true },
  });

  await logAuditEvent({
    actorType: "staff",
    actorId: admin.staffId,
    action: "staff.create",
    target: user.id,
    meta: { staffId: user.id, email: user.email, role: user.role },
  });

  return NextResponse.json({ ok: true, staff: user, temporaryPassword: password }, { status: 201 });
}
