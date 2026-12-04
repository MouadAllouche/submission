import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/guards";
import { getAuthorizedFileForDownload } from "@/lib/upload/submission-service";
import { storagePath } from "@/lib/upload/storage";
import { logAuditEvent } from "@/lib/auth/audit";



function safeDownloadName(name: string): string {
  const base = (name.split(/[/\\]/).pop() || "document.pdf").replace(/[^\x20-\x7E]/g, "_");
  return base.replace(/["\\;]/g, "_") || "document.pdf";
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireSession(request);
  if (session instanceof NextResponse) return session;

  const { id } = await context.params;
  if (!id) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const result = await getAuthorizedFileForDownload({
    fileId: id,
    session: {
      subjectType: session.subjectType,
      teamId: session.subjectType === "team" ? session.teamId : null,
      role: session.subjectType === "staff" ? session.role : null,
    },
  });

  if (!result.ok) {
    const status = result.status;
    // Security event log: no document content/paths.
    await logAuditEvent({
      actorType: session.subjectType,
      actorId: session.subjectType === "team" ? session.teamId : session.staffId,
      action: "file.download.denied",
      target: id,
      meta: { fileId: id, role: session.subjectType === "staff" ? session.role : "team", status },
    }).catch(() => undefined);
    if (status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ error: "Not found" }, { status: 404 }); // generic (no existence leak)
  }

  const file = result.file;
  let fullPath: string;
  try {
    fullPath = storagePath(file.storageKey);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    await stat(fullPath);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const nodeStream = createReadStream(fullPath);
  const webStream = Readable.toWeb(nodeStream) as unknown as ReadableStream;
  const filename = safeDownloadName(file.originalFilename || "document.pdf");

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Length": String(file.sizeBytes),
    },
  });
}
