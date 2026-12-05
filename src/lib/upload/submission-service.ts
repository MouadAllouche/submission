import { prisma } from "@/lib/db";
import { deleteStoredFile } from "./storage";
import type { DeliverableKind } from "./constants";
import { computeSubmissionCompleteness, type SubmissionCompleteness } from "./completeness";

export type SubmissionStatus = {
  githubUrl: string | null;
  designUrl: string | null;
  linksUpdatedAt: string | null;
  files: Record<DeliverableKind, {
    id: string;
    originalFilename: string;
    sizeBytes: number;
    sha256: string;
    uploadedAt: string;
  } | null>;
  completeness: SubmissionCompleteness;
};

export async function getTeamSubmissionStatus(teamId: string): Promise<SubmissionStatus> {
  const [submission, activeFiles] = await Promise.all([
    prisma.submission.findUnique({ where: { teamId }, select: { githubUrl: true, designUrl: true, updatedAt: true } }),
    prisma.deliverableFile.findMany({
      where: { teamId, status: "active" },
      select: { id: true, kind: true, originalFilename: true, sizeBytes: true, sha256: true, uploadedAt: true },
      orderBy: { uploadedAt: "desc" },
    }),
  ]);

  const files = { marketing: null, business: null, evidence: null } as SubmissionStatus["files"];
  for (const f of activeFiles) {
    if (f.kind in files && !files[f.kind as DeliverableKind]) {
      files[f.kind as DeliverableKind] = {
        id: f.id,
        originalFilename: f.originalFilename,
        sizeBytes: Number(f.sizeBytes),
        sha256: f.sha256,
        uploadedAt: f.uploadedAt.toISOString(),
      };
    }
  }

  const githubUrl = submission?.githubUrl ?? null;
  const designUrl = submission?.designUrl ?? null;

  return {
    githubUrl,
    designUrl,
    linksUpdatedAt: submission?.updatedAt ? submission.updatedAt.toISOString() : null,
    files,
    completeness: computeSubmissionCompleteness({ githubUrl, designUrl, files }),
  };
}

export function validateHttpUrl(value: string, fieldLabel: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return `${fieldLabel} is required.`;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return `${fieldLabel} must be a valid URL.`;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return `${fieldLabel} must use http or https.`;
  }
  return null;
}

export function validateGithubRepoUrl(value: string): string | null {
  const base = validateHttpUrl(value, "GitHub repository URL");
  if (base) return base;
  const url = new URL(value.trim());
  const host = url.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") {
    return "GitHub repository URL must be a github.com repository URL.";
  }
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) {
    return "GitHub repository URL must be in the form https://github.com/owner/repo.";
  }
  return null;
}

export async function upsertSubmissionLinks(params: {
  teamId: string;
  githubUrl: string;
  designUrl: string;
}): Promise<{ githubUrl: string; designUrl: string }> {
  const githubUrl = params.githubUrl.trim();
  const designUrl = params.designUrl.trim();
  const row = await prisma.submission.upsert({
    where: { teamId: params.teamId },
    update: { githubUrl, designUrl },
    create: { teamId: params.teamId, githubUrl, designUrl },
    select: { githubUrl: true, designUrl: true },
  });
  return { githubUrl: row.githubUrl ?? "", designUrl: row.designUrl ?? "" };
}

export type RecordUploadResult = { fileId: string; replacedFileIds: string[]; replacedStorageKeys: string[] };

export async function recordUploadedFile(params: {
  teamId: string;
  kind: DeliverableKind;
  originalFilename: string;
  storageKey: string;
  sizeBytes: number;
  sha256: string;
}): Promise<RecordUploadResult> {
  return prisma.$transaction(async (tx) => {
    const previous = await tx.deliverableFile.findMany({
      where: { teamId: params.teamId, kind: params.kind, status: "active" },
      select: { id: true, storageKey: true },
    });

    if (previous.length > 0) {
      await tx.deliverableFile.updateMany({
        where: { id: { in: previous.map((p) => p.id) } },
        data: { status: "replaced" },
      });
    }

    const created = await tx.deliverableFile.create({
      data: {
        teamId: params.teamId,
        kind: params.kind,
        originalFilename: params.originalFilename,
        storageKey: params.storageKey,
        sizeBytes: BigInt(params.sizeBytes),
        sha256: params.sha256,
        mime: "application/pdf",
        status: "active",
      },
      select: { id: true },
    });

    return {
      fileId: created.id,
      replacedFileIds: previous.map((p) => p.id),
      replacedStorageKeys: previous.map((p) => p.storageKey),
    };
  });
}

export async function deleteReplacedBlobs(storageKeys: string[]): Promise<void> {
  for (const key of storageKeys) {
    await deleteStoredFile(key);
  }
}

export async function getAuthorizedFileForDownload(params: {
  fileId: string;
  session: { subjectType: "team" | "staff"; teamId: string | null; role: "admin" | "business" | "marketing" | "technical" | null };
}): Promise<
  | { ok: true; file: { id: string; teamId: string; kind: DeliverableKind; originalFilename: string; storageKey: string; sizeBytes: number; mime: string } }
  | { ok: false; status: 401 | 403 | 404 }
> {
  const session = params.session;
  if (!session.subjectType) return { ok: false, status: 401 };

  const file = await prisma.deliverableFile.findUnique({
    where: { id: params.fileId },
    select: { id: true, teamId: true, kind: true, originalFilename: true, storageKey: true, sizeBytes: true, mime: true, status: true },
  });
  if (!file || file.status !== "active") return { ok: false, status: 404 };

  if (session.subjectType === "team") {
    if (!session.teamId || file.teamId !== session.teamId) return { ok: false, status: 404 };
    return { ok: true, file: { ...file, kind: file.kind as DeliverableKind, sizeBytes: Number(file.sizeBytes) } };
  }

  // staff
  const role = session.role;
  if (!role) return { ok: false, status: 403 };
  if (role === "admin") return { ok: true, file: { ...file, kind: file.kind as DeliverableKind, sizeBytes: Number(file.sizeBytes) } };
  if (role === "business" && (file.kind === "business" || file.kind === "evidence")) {
    return { ok: true, file: { ...file, kind: file.kind as DeliverableKind, sizeBytes: Number(file.sizeBytes) } };
  }
  if (role === "marketing" && file.kind === "marketing") {
    return { ok: true, file: { ...file, kind: file.kind as DeliverableKind, sizeBytes: Number(file.sizeBytes) } };
  }
  // technical mentor has no PDF download access per matrix (only GitHub/design urls) - deny
  // marketing cannot see business/evidence etc.
  return { ok: false, status: 404 };
}

export function isSubmissionOpenState(state: string): boolean {
  return state === "open";
}
