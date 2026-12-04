import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import {
  getClientIp,
  staffLoginEmailLimiter,
  staffLoginIpLimiter,
} from "@/lib/auth/rate-limit";

const GENERIC_AUTH_ERROR = { error: "Invalid credentials" } as const;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;

  const ip = getClientIp(request);
  const ipLimit = staffLoginIpLimiter.check(`staff-login:ip:${ip}`);
  if (!ipLimit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(GENERIC_AUTH_ERROR, { status: 401 });
  }

  const emailRaw = typeof (body as { email?: unknown })?.email === "string"
    ? (body as { email: string }).email
    : "";
  const password = typeof (body as { password?: unknown })?.password === "string"
    ? (body as { password: string }).password
    : "";

  if (!emailRaw || !password) {
    return NextResponse.json(GENERIC_AUTH_ERROR, { status: 401 });
  }

  const email = normalizeEmail(emailRaw);
  const emailLimit = staffLoginEmailLimiter.check(`staff-login:email:${email}`);
  if (!emailLimit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      { status: 429 },
    );
  }

  const user = await prisma.staffUser.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, role: true, active: true },
  });

  // Constant-shape response: verify even when user is missing to avoid an easy
  // timing oracle. The dummy hash is a valid Argon2id string.
  const dummyHash =
    "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHQ$e0rD4Lq2Yq2k3w1z9x8y7w";
  const ok = await verifyPassword(user?.passwordHash ?? dummyHash, password);

  if (!user || !user.active || !ok) {
    return NextResponse.json(GENERIC_AUTH_ERROR, { status: 401 });
  }

  const session = await createSession({
    type: "staff",
    staffId: user.id,
    role: user.role,
  });
  const response = NextResponse.json({ ok: true });
  setSessionCookie(response, session.token, session.expiresAt);
  return response;
}
