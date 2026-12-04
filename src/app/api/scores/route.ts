import { NextResponse, type NextRequest } from "next/server";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireStaffSession } from "@/lib/auth/guards";
import { upsertScore, validateScorePoints, type ScoreCriterion } from "@/lib/scoring";

const CRITERIA = new Set(["business", "validation", "marketing", "technical"]);

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;

  const staff = await requireStaffSession(request); // any staff role
  if (staff instanceof NextResponse) return staff;

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const rec = (body ?? {}) as Record<string, unknown>;
  const teamId = typeof rec.teamId === "string" ? rec.teamId : "";
  const criterion = typeof rec.criterion === "string" && CRITERIA.has(rec.criterion) ? (rec.criterion as ScoreCriterion) : null;
  const points = validateScorePoints((criterion ?? "business") as ScoreCriterion, rec.points);
  const comment = typeof rec.comment === "string" ? rec.comment : null;

  if (!teamId || !criterion) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  if (points === null) return NextResponse.json({ error: "Invalid score value." }, { status: 400 });

  const result = await upsertScore({
    teamId,
    criterion,
    points,
    comment,
    actor: { staffId: staff.staffId, role: staff.role },
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
