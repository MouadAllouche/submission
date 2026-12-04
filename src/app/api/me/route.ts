import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/guards";

export async function GET(request: NextRequest) {
  const session = await requireSession(request);
  if (session instanceof NextResponse) return session;

  return NextResponse.json({
    authenticated: true,
    subjectType: session.subjectType,
    teamId: session.subjectType === "team" ? session.teamId : null,
    staffId: session.subjectType === "staff" ? session.staffId : null,
    role: session.subjectType === "staff" ? session.role : null,
  });
}
