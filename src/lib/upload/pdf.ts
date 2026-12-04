import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { open } from "node:fs/promises";

const execFileAsync = promisify(execFile);

export type PdfValidationResult =
  | { ok: true; pages: number }
  | { ok: false; error: string };

async function readHeadAndTail(filePath: string): Promise<{ head: Buffer; tail: Buffer; size: number }> {
  const handle = await open(filePath, "r");
  try {
    const stat = await handle.stat();
    const size = Number(stat.size);
    const headLen = Math.min(size, 1024);
    const tailLen = Math.min(size, 4096);
    const head = Buffer.alloc(headLen);
    const tail = Buffer.alloc(tailLen);
    await handle.read(head, 0, headLen, 0);
    await handle.read(tail, 0, tailLen, Math.max(0, size - tailLen));
    return { head, tail, size };
  } finally {
    await handle.close();
  }
}

function hasPdfSignature(head: Buffer): boolean {
  // %PDF-
  return head.length >= 5 && head.subarray(0, 5).toString("latin1") === "%PDF-";
}

function hasEofMarker(head: Buffer, tail: Buffer): boolean {
  return head.toString("latin1").includes("%%EOF") || tail.toString("latin1").includes("%%EOF");
}

function hasStartXrefMarker(tail: Buffer, head: Buffer): boolean {
  // startxref is usually near end; xref can appear earlier. We check both buffers.
  const combined = Buffer.concat([head, tail]).toString("latin1");
  return combined.includes("startxref") || combined.includes("xref");
}

function parsePdfInfoOutput(output: string): { pages: number | null; encrypted: boolean | null } {
  const pagesMatch = output.match(/^Pages:\s+(\d+)/m);
  const encryptedMatch = output.match(/^Encrypted:\s+(yes|no)/mi);
  return {
    pages: pagesMatch ? Number(pagesMatch[1]) : null,
    encrypted: encryptedMatch ? encryptedMatch[1]!.toLowerCase() === "yes" : null,
  };
}

/**
 * PDF validation (Milestone 7 / F-14 decision):
 * - Signature + structural markers (%PDF-, %%EOF, startxref/xref)
 * - External structural parse via `pdfinfo` (Poppler) which is installed in the
 *   runtime image/environment and Node-invokable. Rejects encrypted PDFs and
 *   files pdfinfo cannot parse as valid PDFs with pages.
 *
 * This is a real structural validation (not filename/MIME-only). It is not
 * `qpdf --check` (T-04 proposed) because qpdf is not installed in this
 * environment; pdfinfo is available and detects encryption/page metadata.
 * The choice is documented in PROGRESS.md.
 */
export async function validatePdfFile(filePath: string): Promise<PdfValidationResult> {
  const { head, tail, size } = await readHeadAndTail(filePath);
  if (size <= 0) return { ok: false, error: "The file is empty." };
  if (!hasPdfSignature(head)) return { ok: false, error: "The file is not a valid PDF." };
  if (!hasEofMarker(head, tail)) return { ok: false, error: "The PDF file is incomplete or corrupted." };
  if (!hasStartXrefMarker(tail, head)) return { ok: false, error: "The PDF file structure is invalid." };

  let stdout = "";
  let stderr = "";
  try {
    const result = await execFileAsync("pdfinfo", [filePath], {
      timeout: 10_000,
      maxBuffer: 1024 * 1024,
    });
    stdout = result.stdout ?? "";
    stderr = result.stderr ?? "";
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    stdout = e.stdout ?? "";
    stderr = e.stderr ?? "";
    // pdfinfo may exit non-zero for bad password/encrypted or broken files.
    const combined = `${stdout}\n${stderr}\n${e.message ?? ""}`.toLowerCase();
    if (combined.includes("incorrect password") || combined.includes("encrypted")) {
      return { ok: false, error: "Encrypted PDFs are not allowed." };
    }
    if (combined.includes("syntax error") || combined.includes("command line error") || combined.includes("couldn't")) {
      return { ok: false, error: "The PDF file is invalid or corrupted." };
    }
    return { ok: false, error: "The PDF file could not be validated." };
  }

  const combinedErr = `${stderr}`.toLowerCase();
  if (combinedErr.includes("incorrect password")) {
    return { ok: false, error: "Encrypted PDFs are not allowed." };
  }
  // Poppler prints "Syntax Error" / "Command Line Error" for malformed PDFs (sometimes with exit 0).
  if (
    combinedErr.includes("command line error") ||
    combinedErr.includes("syntax error") ||
    combinedErr.includes("couldn't read xref") ||
    combinedErr.includes("couldn't find trailer")
  ) {
    return { ok: false, error: "The PDF file is invalid or corrupted." };
  }

  const meta = parsePdfInfoOutput(stdout);
  if (meta.encrypted === true) {
    return { ok: false, error: "Encrypted PDFs are not allowed." };
  }
  if (!meta.pages || meta.pages < 1) {
    return { ok: false, error: "The PDF file is invalid or contains no pages." };
  }

  return { ok: true, pages: meta.pages };
}
