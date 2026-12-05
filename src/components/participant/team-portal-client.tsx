"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoutButton } from "@/components/participant/logout-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { MAX_PDF_LABEL } from "@/lib/upload/constants";

type FileInfo = {
  id: string;
  originalFilename: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
} | null;

type Completeness = {
  complete: boolean;
  mandatoryDone: number;
  mandatoryTotal: number;
  evidenceSubmitted: boolean;
};

type SubmissionStatus = {
  githubUrl: string | null;
  designUrl: string | null;
  linksUpdatedAt: string | null;
  files: {
    marketing: FileInfo;
    business: FileInfo;
    evidence: FileInfo;
  };
  completeness: Completeness;
};

type PeriodInfo = {
  state: "not_configured" | "not_activated" | "upcoming" | "open" | "closed";
  label: string;
  message: string;
  opensAtLabel: string;
  closesAtLabel: string;
};

const PDF_ITEMS = [
  { kind: "marketing" as const, name: "Marketing strategy PDF", detail: `Required. PDF only. Max ${MAX_PDF_LABEL} per file.` },
  { kind: "business" as const, name: "Business document PDF", detail: `Required. PDF only. Max ${MAX_PDF_LABEL} per file.` },
  { kind: "evidence" as const, name: "Problem-validation evidence PDF(optional)", detail: `Optional. Used by the Business mentor for the 0–5 validation score. PDF only. Max ${MAX_PDF_LABEL} per file.` },
];

function statusBadgeVariant(state: PeriodInfo["state"]): "success" | "warning" | "danger" | "muted" | "secondary" {
  switch (state) {
    case "open": return "success";
    case "upcoming": return "warning";
    case "closed": return "danger";
    case "not_activated": return "secondary";
    case "not_configured": return "muted";
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Algiers",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

async function putLinks(payload: { githubUrl: string; designUrl: string }) {
  const res = await fetch("/api/team/submission/links", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; githubUrl?: string; designUrl?: string };
  if (!res.ok) throw new Error(data.error || "Could not save links.");
  return data;
}

function uploadPdf(kind: string, file: File, onProgress: (pct: number) => void): Promise<{ id: string; originalFilename: string; sizeBytes: number; sha256: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/team/files/${kind}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader("x-filename", file.name);
    xhr.setRequestHeader("content-type", "application/pdf");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Please try again."));
    xhr.onload = () => {
      const data = (() => { try { return JSON.parse(xhr.responseText); } catch { return {}; } })() as { error?: string; file?: { id: string; originalFilename: string; sizeBytes: number; sha256: string } };
      if (xhr.status >= 200 && xhr.status < 300 && data.file) {
        resolve(data.file);
      } else {
        reject(new Error(data.error || "Upload failed. Please try again."));
      }
    };
    xhr.send(file);
  });
}

export function TeamPortalClient({
  teamName,
  initialStatus,
  period,
}: {
  teamName: string;
  initialStatus: SubmissionStatus;
  period: PeriodInfo;
}) {
  const { notify } = useToast();
  const [status, setStatus] = useState<SubmissionStatus>(initialStatus);
  const [githubUrl, setGithubUrl] = useState(initialStatus.githubUrl ?? "");
  const [designUrl, setDesignUrl] = useState(initialStatus.designUrl ?? "");
  const [savingLinks, setSavingLinks] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [uploadErrors, setUploadErrors] = useState<Record<string, string | null>>({});

  const isOpen = period.state === "open";

  const completeness = status.completeness;

  const ledger = useMemo(
    () => [
      { label: "GitHub repository URL", done: !!status.githubUrl, optional: false },
      { label: "Design system + UI/UX URL", done: !!status.designUrl, optional: false },
      { label: "Marketing strategy PDF", done: !!status.files.marketing, optional: false },
      { label: "Business document PDF", done: !!status.files.business, optional: false },
      { label: "Problem-validation evidence PDF", done: !!status.files.evidence, optional: true },
    ],
    [status],
  );

  async function onSaveLinks(e: React.FormEvent) {
    e.preventDefault();
    setLinkError(null);
    setSavingLinks(true);
    try {
      const saved = await putLinks({ githubUrl, designUrl });
      setStatus((s) => ({ ...s, githubUrl: saved.githubUrl ?? githubUrl, designUrl: saved.designUrl ?? designUrl, linksUpdatedAt: new Date().toISOString() }));
      notify({ title: "Links saved", description: "Your submission links were updated.", variant: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save links.";
      setLinkError(msg);
      notify({ title: "Could not save links", description: msg, variant: "error" });
    } finally {
      setSavingLinks(false);
    }
  }

  async function onUpload(kind: "marketing" | "business" | "evidence", file: File | null) {
    if (!file) return;
    setUploadErrors((m) => ({ ...m, [kind]: null }));
    setUploading((m) => ({ ...m, [kind]: true }));
    setProgress((m) => ({ ...m, [kind]: 0 }));
    try {
      const uploaded = await uploadPdf(kind, file, (pct) => setProgress((m) => ({ ...m, [kind]: pct })));
      setStatus((s) => ({
        ...s,
        files: {
          ...s.files,
          [kind]: {
            id: uploaded.id,
            originalFilename: uploaded.originalFilename,
            sizeBytes: uploaded.sizeBytes,
            sha256: uploaded.sha256,
            uploadedAt: new Date().toISOString(),
          },
        },
      }));
      notify({ title: "File uploaded", description: "Your PDF was uploaded successfully.", variant: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed.";
      setUploadErrors((m) => ({ ...m, [kind]: msg }));
      notify({ title: "Upload failed", description: msg, variant: "error" });
    } finally {
      setUploading((m) => ({ ...m, [kind]: false }));
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <NavBar>
        <NavBarInner>
          <NavBrand>
            <KodikosLogo />
            <span className="hidden text-sm text-muted-foreground sm:inline">Team portal</span>
          </NavBrand>
          <NavLinks className="hidden md:flex">
            <NavLink href="/">Home</NavLink>
            <NavLink href="/guidelines">Guidelines</NavLink>
            <NavLink href="/team" active>Team portal</NavLink>
          </NavLinks>
          <NavSpacer />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LogoutButton />
          </div>
        </NavBarInner>
      </NavBar>

      <main className="page-container flex w-full flex-col gap-8 py-10">
        <div className="flex flex-col gap-3 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <h1 className="font-display text-[2.2rem] leading-[1.05] tracking-[-0.03em] text-foreground sm:text-[2.6rem]">{teamName}</h1>
            <p className="text-sm text-muted-foreground">Manage your team submission and review deliverable status.</p>
          </div>
          <Badge variant={statusBadgeVariant(period.state)}>{period.label}</Badge>
        </div>

        <section className="grid gap-6 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Submission period</CardTitle>
                <CardDescription>Server-side status (Africa/Algiers).</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <p className="text-muted-foreground">{period.message}</p>
                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border">
                  <div className="bg-card p-3">
                    <dt className="text-xs font-medium text-muted-foreground">Opens</dt>
                    <dd className="mt-1 font-mono text-sm font-medium text-foreground tabular">{period.opensAtLabel}</dd>
                  </div>
                  <div className="bg-card p-3">
                    <dt className="text-xs font-medium text-muted-foreground">Closes</dt>
                    <dd className="mt-1 font-mono text-sm font-medium text-foreground tabular">{period.closesAtLabel}</dd>
                  </div>
                </dl>
                <p className="text-xs leading-5 text-muted-foreground">
                  Times shown in Africa/Algiers. Submissions are accepted only while the period is configured, activated, and open.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Submission completeness</CardTitle>
                <CardDescription>Current team submission state.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-medium text-foreground">
                      {completeness.complete ? "All mandatory deliverables submitted" : `${completeness.mandatoryDone} of ${completeness.mandatoryTotal} mandatory deliverables submitted`}
                    </p>
                    <span className="font-mono text-xs text-muted-foreground tabular">{completeness.mandatoryDone}/{completeness.mandatoryTotal}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="presentation">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(completeness.mandatoryDone / completeness.mandatoryTotal) * 100}%` }} />
                  </div>
                </div>

                <ul className="divide-y divide-border rounded-md border border-border">
                  {ledger.map((item) => (
                    <li key={item.label} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                      <span className="text-[0.8125rem] text-muted-foreground">
                        {item.label}
                        {item.optional ? <span className="ml-1.5 text-xs text-muted-foreground">(optional)</span> : null}
                      </span>
                      <Badge variant={item.done ? "success" : item.optional ? "secondary" : "muted"}>{item.done ? "Submitted" : "Not submitted"}</Badge>
                    </li>
                  ))}
                </ul>

                <p className="text-muted-foreground">
                  {completeness.complete
                    ? "Your team has submitted all four mandatory deliverables. The evidence PDF is optional and can still be submitted or replaced while the submission period is open."
                    : "Some mandatory deliverables are still missing. The problem-validation evidence PDF is optional."}
                </p>
                {!isOpen ? (
                  <p className="text-muted-foreground">Submission editing is locked because the submission period is not open.</p>
                ) : (
                  <p className="text-muted-foreground">The submission period is open. You can submit or replace deliverables before the deadline.</p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Link deliverables</CardTitle>
                <CardDescription>GitHub repository URL and design/UI-UX URL.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={onSaveLinks} className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label htmlFor="githubUrl">GitHub repository URL</Label>
                      <Input id="githubUrl" name="githubUrl" type="url" value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/owner/repo" disabled={!isOpen || savingLinks} />
                      <p className="text-xs text-muted-foreground">
                        Status: {status.githubUrl ? <span className="text-foreground">Submitted</span> : <span>Not submitted</span>}
                        {status.githubUrl && status.linksUpdatedAt ? ` · Last updated: ${formatDate(status.linksUpdatedAt)}` : ""}
                      </p>
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="designUrl">Design system + UI/UX URL</Label>
                      <Input id="designUrl" name="designUrl" type="url" value={designUrl} onChange={(e) => setDesignUrl(e.target.value)} placeholder="https://..." disabled={!isOpen || savingLinks} />
                      <p className="text-xs text-muted-foreground">
                        Status: {status.designUrl ? <span className="text-foreground">Submitted</span> : <span>Not submitted</span>}
                        {status.designUrl && status.linksUpdatedAt ? ` · Last updated: ${formatDate(status.linksUpdatedAt)}` : ""}
                      </p>
                    </div>
                  </div>
                  {linkError ? <p className="text-sm text-destructive" role="alert">{linkError}</p> : null}
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="submit" disabled={!isOpen || savingLinks}>{savingLinks ? "Saving…" : "Save links"}</Button>
                    {!isOpen ? <p className="text-sm text-muted-foreground">Links are read-only while submissions are closed.</p> : null}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>PDF deliverables</CardTitle>
                <CardDescription>Each PDF must be 20 MiB or less. The evidence PDF is optional. Files are validated server-side.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-md border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
                  <p><span className="font-medium text-foreground">Video evidence:</span> include clickable video URLs inside the Problem-validation evidence PDF, with a short description for each video. Raw video uploads are not required and not supported.</p>
                </div>
                <div className="overflow-auto rounded-md border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Deliverable</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Last updated</TableHead>
                        <TableHead>File size</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {PDF_ITEMS.map((item) => {
                        const file = status.files[item.kind];
                        const busy = !!uploading[item.kind];
                        const pct = progress[item.kind];
                        const err = uploadErrors[item.kind];
                        return (
                          <TableRow key={item.kind}>
                            <TableCell className="font-medium">
                              <div>{item.name}</div>
                              <div className="mt-1 text-xs font-normal text-muted-foreground">{item.detail}</div>
                            </TableCell>
                            <TableCell>
                              {file ? <Badge variant="success">Submitted</Badge> : <Badge variant="muted">Not submitted</Badge>}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-muted-foreground tabular">{file ? formatDate(file.uploadedAt) : "—"}</TableCell>
                            <TableCell className="font-mono text-xs text-muted-foreground tabular">{file ? formatBytes(file.sizeBytes) : "—"}</TableCell>
                            <TableCell>
                              <div className="flex min-w-[220px] flex-col gap-2">
                                {file ? (
                                  <a className="text-sm font-medium text-primary underline-offset-4 hover:underline" href={`/api/files/${file.id}`} target="_blank" rel="noreferrer">
                                    Download
                                  </a>
                                ) : null}
                                {isOpen ? (
                                  <label className="inline-flex cursor-pointer">
                                    <span className="sr-only">Upload {item.name}</span>
                                    <input
                                      type="file"
                                      accept="application/pdf,.pdf"
                                      className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-sm file:border file:border-input file:bg-card file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted disabled:opacity-50"
                                      disabled={busy}
                                      onChange={(e) => {
                                        const f = e.target.files?.[0] ?? null;
                                        void onUpload(item.kind, f);
                                        e.currentTarget.value = "";
                                      }}
                                    />
                                  </label>
                                ) : (
                                  <span className="text-xs text-muted-foreground">Locked</span>
                                )}
                                {busy ? <span className="text-xs text-muted-foreground">Uploading… {pct ?? 0}%</span> : null}
                                {err ? <span className="text-xs text-destructive" role="alert">{err}</span> : null}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                <p className="text-xs text-muted-foreground">
                  Limit: 20 MiB per PDF (independent for each PDF). Previous valid files are kept if a replacement fails.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        <Card>
          <CardHeader>
            <CardTitle>Submission instructions</CardTitle>
            <CardDescription>What to do before the deadline.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <ul className="list-disc space-y-2 pl-5">
              <li>Save both links and upload the two mandatory PDFs before the deadline. The problem-validation evidence PDF is optional.</li>
              <li>Each PDF must be valid and no larger than 20 MiB. Use clickable links inside the evidence PDF for any video evidence.</li>
              <li>You can replace links and PDFs while the submission period is open. After closing, submissions become read-only.</li>
              <li>Commits before closing are allowed; repository activity after closing may be flagged during GitHub verification.</li>
            </ul>
            <div>
              <Link href="/guidelines" className="font-medium text-primary underline-offset-4 hover:underline">Read full submission guidelines</Link>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
