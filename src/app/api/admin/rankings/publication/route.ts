import { NextResponse, type NextRequest } from "next/server";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireAdminSession } from "@/lib/auth/guards";
import { getRankingPublicationState, setRankingPublication } from "@/lib/rankings";

export async function GET(request: NextRequest) {
  const auth = await requireAdminSession(request);
  if (auth instanceof NextResponse) return auth;
  const state = await getRankingPublicationState();
  return NextResponse.json({ publication: state });
}

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;
  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const published = (body as { published?: unknown })?.published;
  if (typeof published !== "boolean") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const state = await setRankingPublication({ published, adminStaffId: admin.staffId });
  return NextResponse.json({ ok: true, publication: state });
}
