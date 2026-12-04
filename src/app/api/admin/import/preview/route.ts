import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireAdminSession } from "@/lib/auth/guards";
import { buildImportPreview, toPublicPreview } from "@/lib/import/csv";
import { putPreview } from "@/lib/import/preview-store";

const MAX_CSV_BYTES = 5 * 1024 * 1024; // 5 MiB is generous for 64-row CSV; prevents abuse.

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;

  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return NextResponse.json({ error: "Expected multipart/form-data file upload." }, { status: 400 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "CSV file is required." }, { status: 400 });
  }
  if (file.size > MAX_CSV_BYTES) {
    return NextResponse.json({ error: "CSV file is too large." }, { status: 400 });
  }

  let csvText: string;
  try {
    // Read as UTF-8 text; parser also strips BOM.
    csvText = await file.text();
  } catch {
    return NextResponse.json({ error: "Could not read CSV file as UTF-8 text." }, { status: 400 });
  }

  const [existingTeams, existingParticipants] = await Promise.all([
    prisma.team.findMany({ select: { id: true, name: true, nameKey: true, codeDigest: true } }),
    prisma.participant.findMany({
      select: {
        id: true,
        registrationId: true,
        firstName: true,
        familyName: true,
        teamId: true,
        checkinStatusRaw: true,
        checkinAtRaw: true,
        checkinMethodRaw: true,
      },
    }),
  ]);

  const preview = buildImportPreview({ csvText, existingTeams, existingParticipants });
  const previewId = putPreview(admin.staffId, preview);

  return NextResponse.json({
    ok: true,
    previewId,
    preview: toPublicPreview(preview),
  });
}
