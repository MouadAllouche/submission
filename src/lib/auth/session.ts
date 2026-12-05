import { createHash, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

const isProduction = process.env.NODE_ENV === "production";

// `__Host-` requires the Secure attribute; browsers reject it on plain HTTP.
// Keep the hardened name/attributes in production and use a plain dev name.
export const SESSION_COOKIE_NAME = isProduction
  ? "__Host-kodikos_session"
  : "kodikos_session";

export type SessionSubject =
  | { type: "team"; teamId: string }
  | { type: "staff"; staffId: string; role: "admin" | "business" | "marketing" | "technical" };

type SessionDurations = {
  absoluteMs: number;
  idleMs: number;
};

const TEAM_DURATIONS: SessionDurations = {
  absoluteMs: 24 * 60 * 60 * 1000,
  idleMs: 12 * 60 * 60 * 1000,
};

const STAFF_DURATIONS: SessionDurations = {
  absoluteMs: 12 * 60 * 60 * 1000,
  idleMs: 2 * 60 * 60 * 1000,
};

function durationsFor(type: "team" | "staff"): SessionDurations {
  return type === "team" ? TEAM_DURATIONS : STAFF_DURATIONS;
}

function hashSessionToken(token: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error("SESSION_SECRET is not set");
  }
  return createHash("sha256").update(`${secret}:${token}`, "utf8").digest("hex");
}

function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

function sessionExpiry(type: "team" | "staff", now = new Date()): Date {
  const d = durationsFor(type);
  return new Date(now.getTime() + d.idleMs);
}

function absoluteExpiry(createdAt: Date, type: "team" | "staff"): Date {
  const d = durationsFor(type);
  return new Date(createdAt.getTime() + d.absoluteMs);
}

export function sessionCookieOptions(expires: Date) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

export async function createSession(subject: SessionSubject): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = sessionExpiry(subject.type, now);

  if (subject.type === "team") {
    await prisma.session.create({
      data: {
        tokenHash,
        subjectType: "team",
        teamId: subject.teamId,
        expiresAt,
        createdAt: now,
      },
    });
  } else {
    await prisma.session.create({
      data: {
        tokenHash,
        subjectType: "staff",
        staffId: subject.staffId,
        expiresAt,
        createdAt: now,
      },
    });
  }

  return { token, expiresAt };
}

export async function revokeSessionByToken(token: string): Promise<void> {
  const tokenHash = hashSessionToken(token);
  await prisma.session.deleteMany({ where: { tokenHash } });
}

export async function revokeTeamSessions(teamId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { teamId } });
}

export async function revokeStaffSessions(staffId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { staffId } });
}

export type AuthenticatedSession = {
  id: string;
  subjectType: "team" | "staff";
  teamId: string | null;
  staffId: string | null;
  role: "admin" | "business" | "marketing" | "technical" | null;
  expiresAt: Date;
  createdAt: Date;
};

export async function getSessionFromRequest(
  request: NextRequest,
): Promise<AuthenticatedSession | null> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return getSessionByToken(token);
}

export async function getSessionByToken(
  token: string,
): Promise<AuthenticatedSession | null> {
  const tokenHash = hashSessionToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      staff: { select: { id: true, role: true, active: true } },
      team: { select: { id: true } },
    },
  });
  if (!session) return null;

  const now = new Date();
  const abs = absoluteExpiry(session.createdAt, session.subjectType);
  const expired = session.expiresAt <= now || abs <= now;
  if (expired) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  if (session.subjectType === "staff") {
    if (!session.staff || !session.staff.active) {
      await prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }
  } else {
    if (!session.team) {
      await prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }
  }

  // Sliding idle timeout: extend on use, but never beyond absolute lifetime.
  const nextIdleExpiry = sessionExpiry(session.subjectType, now);
  const nextExpiry = nextIdleExpiry < abs ? nextIdleExpiry : abs;
  if (nextExpiry.getTime() !== session.expiresAt.getTime()) {
    await prisma.session.update({
      where: { id: session.id },
      data: { expiresAt: nextExpiry },
    });
  }

  return {
    id: session.id,
    subjectType: session.subjectType,
    teamId: session.teamId,
    staffId: session.staffId,
    role: session.staff?.role ?? null,
    expiresAt: nextExpiry,
    createdAt: session.createdAt,
  };
}

export function setSessionCookie(response: NextResponse, token: string, expiresAt: Date): void {
  const opts = sessionCookieOptions(expiresAt);
  response.cookies.set(opts.name, token, opts);
}

export function clearSessionCookie(response: NextResponse): void {
  const opts = sessionCookieOptions(new Date(0));
  response.cookies.set(opts.name, "", { ...opts, expires: new Date(0), maxAge: 0 });
}

export function getSessionTokenFromRequest(request: NextRequest): string | null {
  return request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
}
