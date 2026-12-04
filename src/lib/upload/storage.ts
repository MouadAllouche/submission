import { createHash, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat, readdir } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";

export function uploadRoot(): string {
  return process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.join(process.cwd(), "uploads");
}

export function tmpDir(): string {
  return path.join(uploadRoot(), "tmp");
}

export function filesDir(): string {
  return path.join(uploadRoot(), "files");
}

export async function ensureStorageDirs(): Promise<void> {
  await mkdir(tmpDir(), { recursive: true });
  await mkdir(filesDir(), { recursive: true });
}

export function makeStorageKey(teamId: string, kind: string): string {
  return `${teamId}/${kind}/${randomUUID()}.pdf`;
}

export function storagePath(storageKey: string): string {
  const root = filesDir();
  const full = path.resolve(root, storageKey);
  if (!full.startsWith(root + path.sep)) {
    throw new Error("Invalid storage key");
  }
  return full;
}

export function tmpPath(name: string): string {
  return path.join(tmpDir(), name);
}

export type StreamToTempResult = {
  path: string;
  sizeBytes: number;
  sha256: string;
};

export async function streamRequestToTemp(params: {
  body: ReadableStream<Uint8Array>;
  maxBytes: number;
}): Promise<StreamToTempResult> {
  await ensureStorageDirs();
  const name = `${Date.now()}-${randomUUID()}.part`;
  const dest = tmpPath(name);
  const hash = createHash("sha256");
  let sizeBytes = 0;
  let tooLarge = false;

  const limiter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      sizeBytes += chunk.length;
      if (sizeBytes > params.maxBytes) {
        tooLarge = true;
        cb(new Error("FILE_TOO_LARGE"));
        return;
      }
      hash.update(chunk);
      cb(null, chunk);
    },
  });

  const readable = Readable.fromWeb(params.body as import("stream/web").ReadableStream);
  const writable = createWriteStream(dest, { flags: "wx" });

  try {
    await pipeline(readable, limiter, writable);
  } catch (err) {
    // Ensure partial file is removed.
    await rm(dest, { force: true });
    if (tooLarge || (err instanceof Error && err.message === "FILE_TOO_LARGE")) {
      const e = new Error("FILE_TOO_LARGE");
      (e as Error & { code?: string }).code = "FILE_TOO_LARGE";
      throw e;
    }
    throw err;
  }

  return { path: dest, sizeBytes, sha256: hash.digest("hex") };
}

export async function publishTempFile(temp: string, storageKey: string): Promise<string> {
  const dest = storagePath(storageKey);
  await mkdir(path.dirname(dest), { recursive: true });
  await rename(temp, dest);
  return dest;
}

export async function deleteStoredFile(storageKey: string): Promise<void> {
  try {
    await rm(storagePath(storageKey), { force: true });
  } catch {
    // Best-effort; caller may log/handle.
  }
}

export async function deleteTempFile(filePath: string): Promise<void> {
  await rm(filePath, { force: true });
}

export async function cleanupOrphanTmpFiles(maxAgeMs = 6 * 60 * 60 * 1000): Promise<number> {
  await ensureStorageDirs();
  const dir = tmpDir();
  let removed = 0;
  const entries = await readdir(dir).catch(() => [] as string[]);
  const now = Date.now();
  for (const entry of entries) {
    const full = path.join(dir, entry);
    try {
      const s = await stat(full);
      if (now - s.mtimeMs > maxAgeMs) {
        await rm(full, { force: true });
        removed++;
      }
    } catch {
      // ignore
    }
  }
  return removed;
}

export function isFileTooLargeError(err: unknown): boolean {
  return err instanceof Error && (err.message === "FILE_TOO_LARGE" || (err as Error & { code?: string }).code === "FILE_TOO_LARGE");
}
