import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { digestTeamCodeInput, normalizeTeamCode } from "@/lib/auth/team-code";
import {
  createSession,
  setSessionCookie,
} from "@/lib/auth/session";
import {
  getClientIp,
  teamLoginDigestLimiter,
  teamLoginIpLimiter,
} from "@/lib/auth/rate-limit";

const GENERIC_AUTH_ERROR = { error: "Invalid credentials" } as const;

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;

  const ip = getClientIp(request);
  const ipLimit = teamLoginIpLimiter.check(`team-login:ip:${ip}`);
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

  const code = typeof (body as { code?: unknown })?.code === "string"
    ? ((body as { code: string }).code)
    : "";
  if (!code) {
    return NextResponse.json(GENERIC_AUTH_ERROR, { status: 401 });
  }

  const normalized = normalizeTeamCode(code);
  if (!normalized) {
    return NextResponse.json(GENERIC_AUTH_ERROR, { status: 401 });
  }

  const digest = digestTeamCodeInput(code);
  const digestLimit = teamLoginDigestLimiter.check(`team-login:digest:${digest}`);
  if (!digestLimit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      { status: 429 },
    );
  }

  const team = await prisma.team.findUnique({
    where: { codeDigest: digest },
    select: { id: true },
  });

  if (!team) {
    return NextResponse.json(GENERIC_AUTH_ERROR, { status: 401 });
  }

  const session = await createSession({ type: "team", teamId: team.id });
  const response = NextResponse.json({ ok: true });
  setSessionCookie(response, session.token, session.expiresAt);
  return response;
}
