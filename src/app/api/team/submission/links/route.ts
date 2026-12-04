import { NextResponse, type NextRequest } from "next/server";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireTeamSession } from "@/lib/auth/guards";
import { getSubmissionPeriodInfo } from "@/lib/submission-period";
import {
  getTeamSubmissionStatus,
  upsertSubmissionLinks,
  validateGithubRepoUrl,
  validateHttpUrl,
} from "@/lib/upload/submission-service";

export async function GET(request: NextRequest) {
  const session = await requireTeamSession(request);
  if (session instanceof NextResponse) return session;

  const status = await getTeamSubmissionStatus(session.teamId);
  return NextResponse.json({
    githubUrl: status.githubUrl,
    designUrl: status.designUrl,
  });
}

export async function PUT(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;

  const session = await requireTeamSession(request);
  if (session instanceof NextResponse) return session;

  const period = await getSubmissionPeriodInfo();
  if (period.state !== "open") {
    return NextResponse.json(
      { error: "Submissions are not open. Links can only be edited during the active submission period." },
      { status: 409 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const raw = body as { githubUrl?: unknown; designUrl?: unknown };
  const hasGithub = typeof raw?.githubUrl === "string";
  const hasDesign = typeof raw?.designUrl === "string";
  if (!hasGithub && !hasDesign) {
    return NextResponse.json({ error: "Provide a GitHub repository URL or a design/UI-UX URL." }, { status: 400 });
  }

  const current = await getTeamSubmissionStatus(session.teamId);
  const githubUrl = hasGithub ? (raw.githubUrl as string) : (current.githubUrl ?? "");
  const designUrl = hasDesign ? (raw.designUrl as string) : (current.designUrl ?? "");

  if (hasGithub) {
    const githubError = validateGithubRepoUrl(githubUrl);
    if (githubError) return NextResponse.json({ error: githubError }, { status: 400 });
  }
  if (hasDesign) {
    const designError = validateHttpUrl(designUrl, "Design system / UI-UX URL");
    if (designError) return NextResponse.json({ error: designError }, { status: 400 });
  }
  if (!githubUrl.trim() || !designUrl.trim()) {
    return NextResponse.json({ error: "Both URLs are required. Please provide a valid GitHub repository URL and design/UI-UX URL." }, { status: 400 });
  }

  const saved = await upsertSubmissionLinks({
    teamId: session.teamId,
    githubUrl,
    designUrl,
  });

  return NextResponse.json({ ok: true, ...saved });
}
