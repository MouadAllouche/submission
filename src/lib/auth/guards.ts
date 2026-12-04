import { NextResponse, type NextRequest } from "next/server";
import { getSessionFromRequest, type AuthenticatedSession } from "./session";

export type StaffRole = "admin" | "business" | "marketing" | "technical";

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function forbidden(): NextResponse {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function requireSession(
  request: NextRequest,
): Promise<AuthenticatedSession | NextResponse> {
  const session = await getSessionFromRequest(request);
  if (!session) return unauthorized();
  return session;
}

export async function requireTeamSession(
  request: NextRequest,
): Promise<(AuthenticatedSession & { subjectType: "team"; teamId: string }) | NextResponse> {
  const session = await requireSession(request);
  if (session instanceof NextResponse) return session;
  if (session.subjectType !== "team" || !session.teamId) return forbidden();
  return session as AuthenticatedSession & { subjectType: "team"; teamId: string };
}

export async function requireStaffSession(
  request: NextRequest,
  roles?: StaffRole[],
): Promise<
  | (AuthenticatedSession & {
      subjectType: "staff";
      staffId: string;
      role: StaffRole;
    })
  | NextResponse
> {
  const session = await requireSession(request);
  if (session instanceof NextResponse) return session;
  if (session.subjectType !== "staff" || !session.staffId || !session.role) {
    return forbidden();
  }
  if (roles && !roles.includes(session.role)) {
    return forbidden();
  }
  return session as AuthenticatedSession & {
    subjectType: "staff";
    staffId: string;
    role: StaffRole;
  };
}

export async function requireAdminSession(request: NextRequest) {
  return requireStaffSession(request, ["admin"]);
}

export function hasStaffRole(session: AuthenticatedSession, roles: StaffRole[]): boolean {
  return session.subjectType === "staff" && !!session.role && roles.includes(session.role);
}
