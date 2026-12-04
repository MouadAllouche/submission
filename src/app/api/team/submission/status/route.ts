import { NextResponse, type NextRequest } from "next/server";
import { requireTeamSession } from "@/lib/auth/guards";
import { getSubmissionPeriodInfo } from "@/lib/submission-period";
import { getTeamSubmissionStatus } from "@/lib/upload/submission-service";

export async function GET(request: NextRequest) {
  const session = await requireTeamSession(request);
  if (session instanceof NextResponse) return session;

  const [period, status] = await Promise.all([
    getSubmissionPeriodInfo(),
    getTeamSubmissionStatus(session.teamId),
  ]);

  return NextResponse.json({
    period: {
      state: period.state,
      opensAt: period.opensAt?.toISOString() ?? null,
      closesAt: period.closesAt?.toISOString() ?? null,
      configured: period.configured,
      activated: period.activated,
    },
    submission: status,
  });
}
