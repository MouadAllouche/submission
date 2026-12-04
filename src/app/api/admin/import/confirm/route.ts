import { NextResponse, type NextRequest } from "next/server";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireAdminSession } from "@/lib/auth/guards";
import { getPreview, deletePreview } from "@/lib/import/preview-store";
import { applyImportPreview } from "@/lib/import/apply";

export async function POST(request: NextRequest) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;

  const admin = await requireAdminSession(request);
  if (admin instanceof NextResponse) return admin;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const previewId = typeof (body as { previewId?: unknown })?.previewId === "string"
    ? (body as { previewId: string }).previewId
    : "";
  if (!previewId) {
    return NextResponse.json({ error: "previewId is required." }, { status: 400 });
  }

  const stored = getPreview(admin.staffId, previewId);
  if (!stored) {
    return NextResponse.json({ error: "Import preview not found or expired. Please upload the CSV again." }, { status: 404 });
  }

  if (!stored.preview.ok) {
    return NextResponse.json({ error: "Import preview has errors and cannot be confirmed." }, { status: 400 });
  }

  try {
    const result = await applyImportPreview({ adminId: admin.staffId, preview: stored.preview });
    deletePreview(previewId);
    return NextResponse.json({ ok: true, result });
  } catch {
    // Do not leak internal details (may include DB constraints). Preview remains available for review.
    return NextResponse.json(
      { error: "Import failed. No data was imported." },
      { status: 409 },
    );
  }
}
