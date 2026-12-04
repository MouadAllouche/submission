import { NextResponse, type NextRequest } from "next/server";
import { enforceSameOrigin } from "@/lib/auth/csrf";
import { requireTeamSession } from "@/lib/auth/guards";
import { getSubmissionPeriodInfo } from "@/lib/submission-period";
import { isDeliverableKind, MAX_PDF_BYTES, MAX_PDF_LABEL } from "@/lib/upload/constants";
import { validatePdfFile } from "@/lib/upload/pdf";
import {
  cleanupOrphanTmpFiles,
  deleteStoredFile,
  deleteTempFile,
  isFileTooLargeError,
  makeStorageKey,
  publishTempFile,
  streamRequestToTemp,
} from "@/lib/upload/storage";
import { recordUploadedFile, deleteReplacedBlobs } from "@/lib/upload/submission-service";



function safeFilename(input: string | null): string {
  const raw = (input ?? "upload.pdf").trim();
  const base = raw.split(/[/\\]/).pop() || "upload.pdf";
  const cleaned = base.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 120) || "upload.pdf";
  return cleaned.endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ kind: string }> },
) {
  const csrf = enforceSameOrigin(request);
  if (csrf) return csrf;

  const session = await requireTeamSession(request);
  if (session instanceof NextResponse) return session;

  const { kind } = await context.params;
  if (!isDeliverableKind(kind)) {
    return NextResponse.json({ error: "Invalid deliverable type." }, { status: 400 });
  }

  const period = await getSubmissionPeriodInfo();
  if (period.state !== "open") {
    return NextResponse.json(
      { error: "Submissions are not open. Files can only be uploaded during the active submission period." },
      { status: 409 },
    );
  }

  if (!request.body) {
    return NextResponse.json({ error: "A PDF file is required." }, { status: 400 });
  }

  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("multipart/form-data")) {
    return NextResponse.json(
      { error: "Multipart uploads are not supported. Upload the PDF as the request body." },
      { status: 400 },
    );
  }

  // Fast reject when a truthful content-length is present; real limit is enforced while streaming.
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const n = Number(contentLength);
    if (Number.isFinite(n) && n > MAX_PDF_BYTES) {
      return NextResponse.json(
        { error: `The PDF exceeds the ${MAX_PDF_LABEL} limit.` },
        { status: 413 },
      );
    }
  }

  let temp: { path: string; sizeBytes: number; sha256: string } | null = null;
  try {
    temp = await streamRequestToTemp({ body: request.body, maxBytes: MAX_PDF_BYTES });

    if (temp.sizeBytes <= 0) {
      await deleteTempFile(temp.path);
      return NextResponse.json({ error: "The file is empty." }, { status: 400 });
    }

    const validation = await validatePdfFile(temp.path);
    if (!validation.ok) {
      await deleteTempFile(temp.path);
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const storageKey = makeStorageKey(session.teamId, kind);
    const originalFilename = safeFilename(request.headers.get("x-filename"));

    // Atomic publish to final storage (same volume as tmp).
    await publishTempFile(temp.path, storageKey);
    const sizeBytes = temp.sizeBytes;
    const sha256 = temp.sha256;
    temp = null; // moved

    let record: { fileId: string; replacedStorageKeys: string[] };
    try {
      record = await recordUploadedFile({
        teamId: session.teamId,
        kind,
        originalFilename,
        storageKey,
        sizeBytes,
        sha256,
      });
    } catch (err) {
      // DB failed after publish: remove newly published blob, keep previous valid record/file.
      await deleteStoredFile(storageKey).catch(() => undefined);
      throw err;
    }

    // After DB commit: remove old replaced blobs (best effort).
    await deleteReplacedBlobs(record.replacedStorageKeys).catch(() => undefined);
    void cleanupOrphanTmpFiles().catch(() => undefined);

    return NextResponse.json({
      ok: true,
      file: {
        id: record.fileId,
        kind,
        originalFilename,
        sizeBytes,
        sha256,
      },
    });
  } catch (err) {
    void cleanupOrphanTmpFiles().catch(() => undefined);
    if (temp) {
      await deleteTempFile(temp.path).catch(() => undefined);
    }
    if (isFileTooLargeError(err)) {
      return NextResponse.json({ error: `The PDF exceeds the ${MAX_PDF_LABEL} limit.` }, { status: 413 });
    }
    return NextResponse.json({ error: "The upload could not be completed. Please try again." }, { status: 500 });
  }
}
