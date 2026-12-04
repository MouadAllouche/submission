import { randomUUID } from "node:crypto";
import type { ImportPreview } from "./csv";

type StoredPreview = {
  id: string;
  adminId: string;
  fileSha256: string;
  createdAt: number;
  preview: ImportPreview;
};

const TTL_MS = 15 * 60 * 1000;
const store = new Map<string, StoredPreview>();

function prune(now = Date.now()) {
  for (const [id, value] of store) {
    if (value.createdAt + TTL_MS <= now) store.delete(id);
  }
}

export function putPreview(adminId: string, preview: ImportPreview): string {
  prune();
  const id = randomUUID();
  store.set(id, { id, adminId, fileSha256: preview.fileSha256, createdAt: Date.now(), preview });
  return id;
}

export function getPreview(adminId: string, previewId: string): StoredPreview | null {
  prune();
  const value = store.get(previewId);
  if (!value) return null;
  if (value.adminId !== adminId) return null;
  if (value.createdAt + TTL_MS <= Date.now()) {
    store.delete(previewId);
    return null;
  }
  return value;
}

export function deletePreview(previewId: string): void {
  store.delete(previewId);
}

export function clearPreviewStore(): void {
  store.clear();
}
