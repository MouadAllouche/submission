"use client";

import { useEffect, useState } from "react";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";

type TeamRow = { id: string; name: string; participantCount: number; createdAt: string; updatedAt: string };
type Participant = { id: string; registrationId: string; firstName: string; familyName: string; checkinStatusRaw: string | null; checkinAtRaw: string | null; checkinMethodRaw: string | null };
type GithubCheck = { id: string; status: string; initialSha: string | null; finalSha: string | null; pushedAtSeen: string | null; details: Record<string, unknown> | null; checkedAt: string };
type ScoreRow = { criterion: "business"|"validation"|"marketing"|"technical"; points: number; comment: string | null; evaluatorId: string; evaluatorRole: string; updatedAt: string };
type SubmissionFile = { id: string; originalFilename: string; sizeBytes: number; sha256: string; uploadedAt: string } | null;
type Completeness = { complete: boolean; mandatoryDone: number; mandatoryTotal: number; evidenceSubmitted: boolean };
type TeamDetail = {
  id: string; name: string; createdAt: string; updatedAt: string; participants: Participant[];
  scoreBreakdown?: { scores: Record<ScoreRow["criterion"], ScoreRow | null>; total: number; maxTotal: number } | null;
  deliverableFiles?: { marketing: SubmissionFile; business: SubmissionFile; evidence: SubmissionFile };
  completeness?: Completeness;
  submission?: { githubUrl: string | null; designUrl: string | null; updatedAt: string } | null;
  github?: { githubUrl: string | null; repo: { owner: string; repo: string; canonicalUrl: string } | null; installationUrl: string | null; latest: GithubCheck | null; history: GithubCheck[] } | null;
};
type ImportRun = { id: string; fileSha256: string; counts: Record<string, unknown>; createdAt: string; admin: { id: string; name: string; email: string } };

type Preview = {
  ok: boolean;
  fileSha256: string;
  totalRows: number;
  columns: string[];
  errors: { rowNumber: number; level: "error" | "warning"; message: string; registrationId?: string }[];
  warnings: { rowNumber: number; level: "error" | "warning"; message: string; registrationId?: string }[];
  teams: { teamName: string; memberCount: number; registrationIds: string[]; action: string; conflicts: string[]; warnings: string[]; existingTeamId?: string }[];
  participants: { registrationId: string; teamName: string; action: string; conflicts: string[] }[];
  summary: { newTeams: number; existingTeams: number; unchangedTeams: number; conflictTeams: number; newParticipants: number; unchangedParticipants: number; updatedParticipants: number; conflictParticipants: number; invalidRows: number };
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, credentials: "same-origin" });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || "Request failed.");
  }
  return data;
}

export function AdminTeamsManager() {
  const { notify } = useToast();
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [runs, setRuns] = useState<ImportRun[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<TeamDetail | null>(null);
  const [selectedLoading, setSelectedLoading] = useState(false);

  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [resetCodeResult, setResetCodeResult] = useState<{ teamName: string; code: string } | null>(null);
  const [githubBusy, setGithubBusy] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [scoreBusy, setScoreBusy] = useState<string | null>(null);
  const [scoreDraft, setScoreDraft] = useState<Record<string, { points: string; comment: string }>>({});

  async function loadTeams(q = query) {
    const data = await api<{ teams: TeamRow[] }>(`/api/admin/teams?q=${encodeURIComponent(q)}`);
    setTeams(data.teams);
  }

  async function loadRuns() {
    const data = await api<{ runs: ImportRun[] }>("/api/admin/import/runs");
    setRuns(data.runs);
  }

  async function refresh(q = query) {
    setError(null);
    try {
      await Promise.all([loadTeams(q), loadRuns()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void (async () => {
      try {
        const [teamsData, runsData] = await Promise.all([
          api<{ teams: TeamRow[] }>(`/api/admin/teams?q=`),
          api<{ runs: ImportRun[] }>("/api/admin/import/runs"),
        ]);
        setTeams(teamsData.teams);
        setRuns(runsData.runs);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load admin data.");
      } finally {
        setLoading(false);
      }
    })();
    if (typeof window !== "undefined") {
      const id = new URLSearchParams(window.location.search).get("team");
      if (id) void openTeam(id);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    try {
      await loadTeams(query);
    } catch (e) {
      notify({ title: "Search failed", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    }
  }

  async function openTeam(teamId: string) {
    setSelectedLoading(true);
    try {
      const data = await api<{ team: TeamDetail }>(`/api/admin/teams/${teamId}`);
      setSelected(data.team);
      const sb = data.team.scoreBreakdown?.scores;
      if (sb) {
        setScoreDraft({
          business: { points: sb.business ? String(sb.business.points) : "", comment: sb.business?.comment ?? "" },
          validation: { points: sb.validation ? String(sb.validation.points) : "", comment: sb.validation?.comment ?? "" },
          marketing: { points: sb.marketing ? String(sb.marketing.points) : "", comment: sb.marketing?.comment ?? "" },
          technical: { points: sb.technical ? String(sb.technical.points) : "", comment: sb.technical?.comment ?? "" },
        });
      }
    } catch (e) {
      notify({ title: "Could not load team", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    } finally {
      setSelectedLoading(false);
    }
  }

  async function resetCode(teamId: string, teamName: string) {
    if (!confirm(`Reset the team code for "${teamName}"? Existing team sessions will be invalidated.`)) return;
    try {
      const data = await api<{ ok: true; teamId: string; teamCode: string }>("/api/admin/teams/reset-code", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ teamId }),
      });
      setResetCodeResult({ teamName, code: data.teamCode });
      notify({ title: "Team code reset", description: "The new code is shown once. Share it securely.", variant: "success" });
    } catch (e) {
      notify({ title: "Reset failed", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    }
  }

  async function reverifyGithub(teamId: string) {
    setGithubBusy(true);
    try {
      const data = await api<{ ok: true; result: { status: string; reason: string } }>("/api/admin/github/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ teamId }),
      });
      notify({ title: "GitHub verification updated", description: `${data.result.status}: ${data.result.reason}`, variant: data.result.status === "post_deadline_changes" ? "error" : "success" });
      await openTeam(teamId);
    } catch (e) {
      notify({ title: "Verification failed", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    } finally {
      setGithubBusy(false);
    }
  }

  async function reviewGithub(teamId: string, status: string) {
    setGithubBusy(true);
    try {
      await api<{ ok: true }>("/api/admin/github/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ teamId, status, note: reviewNote }),
      });
      notify({ title: "Review recorded", description: `Status set to ${status}.`, variant: "success" });
      setReviewNote("");
      await openTeam(teamId);
    } catch (e) {
      notify({ title: "Review failed", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    } finally {
      setGithubBusy(false);
    }
  }

  async function saveScore(teamId: string, criterion: "business"|"validation"|"marketing"|"technical", max: number) {
    const draft = scoreDraft[criterion] ?? { points: "", comment: "" };
    const points = Number(draft.points);
    if (!Number.isInteger(points) || points < 0 || points > max) {
      notify({ title: "Invalid score", description: `Enter an integer between 0 and ${max}.`, variant: "error" });
      return;
    }
    setScoreBusy(criterion);
    try {
      await api<{ ok: true }>("/api/scores", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ teamId, criterion, points, comment: draft.comment || undefined }),
      });
      notify({ title: "Score saved", description: `${criterion} set to ${points} (admin override/audit).`, variant: "success" });
      await openTeam(teamId);
    } catch (e) {
      notify({ title: "Score save failed", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    } finally {
      setScoreBusy(null);
    }
  }

  async function uploadPreview(e: React.FormEvent) {
    e.preventDefault();
    if (!csvFile) return;
    setPreviewLoading(true);
    setPreview(null);
    setPreviewId(null);
    try {
      const form = new FormData();
      form.set("file", csvFile);
      const data = await api<{ ok: true; previewId: string; preview: Preview }>("/api/admin/import/preview", {
        method: "POST",
        body: form,
      });
      setPreviewId(data.previewId);
      setPreview(data.preview);
      notify({ title: "Preview ready", description: "Review the changes before confirming the import." });
    } catch (e) {
      notify({ title: "Preview failed", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    } finally {
      setPreviewLoading(false);
    }
  }

  async function confirmImport() {
    if (!previewId || !preview) return;
    if (!preview.ok) return;
    if (!confirm("Confirm this CSV import? Changes will be applied transactionally.")) return;
    setConfirmLoading(true);
    try {
      const data = await api<{ ok: true; result: Record<string, unknown> }>("/api/admin/import/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ previewId }),
      });
      notify({ title: "Import completed", description: `Teams/participants updated. Run: ${String((data.result as { importRunId?: string }).importRunId ?? "")}`, variant: "success" });
      setPreview(null);
      setPreviewId(null);
      setCsvFile(null);
      await Promise.all([loadTeams(query), loadRuns()]);
      if (selected) await openTeam(selected.id);
    } catch (e) {
      notify({ title: "Import failed", description: e instanceof Error ? e.message : "No data was imported.", variant: "error" });
    } finally {
      setConfirmLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <NavBar>
        <NavBarInner>
          <NavBrand>
            <KodikosLogo />
            <span className="hidden text-sm text-muted-foreground sm:inline">Admin team management</span>
          </NavBrand>
          <NavLinks className="hidden md:flex">
            <NavLink href="/admin">Overview</NavLink>
            <NavLink href="/admin/teams" active>Teams</NavLink>
          </NavLinks>
          <NavSpacer />
          <ThemeToggle />
        </NavBarInner>
      </NavBar>

      <main className="page-container flex w-full flex-col gap-8 py-10">
        <div className="space-y-2 border-b border-border pb-6">
          <h1 className="font-display text-[2.2rem] leading-[1.05] tracking-[-0.03em] text-foreground sm:text-[2.6rem]">Team management</h1>
          <p className="max-w-3xl text-sm leading-6 text-muted-foreground">Import teams from CSV, review changes, and manage team access.</p>
        </div>

        {error ? <ErrorState title="Could not load admin data" message={error} action={<Button variant="outline" size="sm" onClick={() => void refresh()}>Retry</Button>} /> : null}
        {loading ? <LoadingState label="Loading teams and import history…" /> : null}

        {resetCodeResult ? (
          <Card className="border-primary/20">
            <CardHeader>
              <CardTitle>New team code (shown once)</CardTitle>
              <CardDescription>Share this code securely with {resetCodeResult.teamName}. It will not be shown again.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <code className="rounded-md bg-secondary px-3 py-2 text-sm font-semibold text-secondary-foreground">{resetCodeResult.code}</code>
              <Button variant="outline" size="sm" onClick={() => setResetCodeResult(null)}>Dismiss</Button>
            </CardContent>
          </Card>
        ) : null}

        <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <Card>
            <CardHeader>
              <CardTitle>CSV import</CardTitle>
              <CardDescription>Upload a CSV, review the preview, then confirm. No data is changed until confirmation.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={uploadPreview} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="grid flex-1 gap-1.5">
                  <Label htmlFor="csv-file">CSV file</Label>
                  <Input id="csv-file" type="file" accept=".csv,text/csv" onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)} />
                </div>
                <Button type="submit" disabled={!csvFile || previewLoading}>{previewLoading ? "Validating…" : "Preview import"}</Button>
              </form>

              {preview ? (
                <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={preview.ok ? "success" : "danger"}>{preview.ok ? "Ready to confirm" : "Has errors"}</Badge>
                    <Badge variant="muted">{preview.totalRows} rows</Badge>
                    <Badge variant="muted">SHA-256 {preview.fileSha256.slice(0, 12)}…</Badge>
                  </div>

                  <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                    <p>New teams: <span className="font-medium text-foreground">{preview.summary.newTeams}</span></p>
                    <p>Existing/unchanged teams: <span className="font-medium text-foreground">{preview.summary.existingTeams}</span> ({preview.summary.unchangedTeams} unchanged)</p>
                    <p>New participants: <span className="font-medium text-foreground">{preview.summary.newParticipants}</span></p>
                    <p>Updated participants: <span className="font-medium text-foreground">{preview.summary.updatedParticipants}</span></p>
                    <p>Unchanged participants: <span className="font-medium text-foreground">{preview.summary.unchangedParticipants}</span></p>
                    <p>Conflicts: <span className="font-medium text-foreground">{preview.summary.conflictTeams + preview.summary.conflictParticipants}</span></p>
                  </div>

                  {preview.errors.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-destructive">Errors (import blocked)</p>
                      <ul className="list-disc space-y-1 pl-5 text-sm text-destructive">
                        {preview.errors.slice(0, 20).map((issue, i) => (
                          <li key={i}>{issue.rowNumber > 0 ? `Row ${issue.rowNumber}: ` : ""}{issue.message}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {preview.warnings.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-foreground">Warnings</p>
                      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                        {preview.warnings.slice(0, 20).map((issue, i) => (
                          <li key={i}>{issue.rowNumber > 0 ? `Row ${issue.rowNumber}: ` : ""}{issue.message}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div className="space-y-2">
                    <p className="text-sm font-medium text-foreground">Team preview</p>
                    <div className="max-h-56 overflow-auto rounded-lg border border-border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Team</TableHead>
                            <TableHead>Members</TableHead>
                            <TableHead>Action</TableHead>
                            <TableHead>Notes</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {preview.teams.map((t) => (
                            <TableRow key={`${t.teamName}-${t.action}`}>
                              <TableCell className="font-medium">{t.teamName}</TableCell>
                              <TableCell>{t.memberCount}</TableCell>
                              <TableCell><Badge variant={t.action === "conflict" ? "danger" : t.action === "create" ? "success" : t.action === "update" ? "warning" : "muted"}>{t.action}</Badge></TableCell>
                              <TableCell className="text-muted-foreground">{[...t.conflicts, ...t.warnings].join(" ") || "—"}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button onClick={() => void confirmImport()} disabled={!preview.ok || confirmLoading}>
                      {confirmLoading ? "Importing…" : "Confirm import"}
                    </Button>
                    <Button variant="outline" onClick={() => { setPreview(null); setPreviewId(null); }}>Clear preview</Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Import history</CardTitle>
              <CardDescription>Recent CSV imports (audit trail).</CardDescription>
            </CardHeader>
            <CardContent>
              {runs.length === 0 ? (
                <EmptyState title="No imports yet" description="Import a CSV file to create teams and participants." />
              ) : (
                <div className="max-h-[28rem] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>When</TableHead>
                        <TableHead>Admin</TableHead>
                        <TableHead>Rows</TableHead>
                        <TableHead>Result</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {runs.map((run) => {
                        const c = run.counts as Record<string, number | string>;
                        return (
                          <TableRow key={run.id}>
                            <TableCell className="text-muted-foreground">{new Date(run.createdAt).toLocaleString()}</TableCell>
                            <TableCell>{run.admin.name}</TableCell>
                            <TableCell>{String(c.totalRows ?? "—")}</TableCell>
                            <TableCell className="text-muted-foreground">+{String(c.createdTeams ?? 0)} teams, +{String(c.createdParticipants ?? 0)} people</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <Card>
            <CardHeader>
              <CardTitle>Teams</CardTitle>
              <CardDescription>Search and inspect imported teams.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={onSearch} className="flex gap-2">
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by team name" aria-label="Search by team name" />
                <Button type="submit" variant="outline">Search</Button>
              </form>
              {teams.length === 0 && !loading ? (
                <EmptyState title="No teams found" description="Import a CSV or adjust the search." />
              ) : (
                <div className="max-h-[28rem] overflow-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Team</TableHead>
                        <TableHead>Participants</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {teams.map((team) => (
                        <TableRow key={team.id}>
                          <TableCell className="font-medium">{team.name}</TableCell>
                          <TableCell>{team.participantCount}</TableCell>
                          <TableCell>
                            <Button size="sm" variant="outline" onClick={() => void openTeam(team.id)}>View</Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Team details</CardTitle>
              <CardDescription>{selected ? selected.name : "Select a team to inspect participants and manage access."}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {selectedLoading ? <LoadingState label="Loading team…" /> : null}
              {!selected && !selectedLoading ? (
                <EmptyState title="No team selected" description="Choose a team from the list." />
              ) : null}
              {selected ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => void resetCode(selected.id, selected.name)}>Reset team code</Button>
                    <Button size="sm" variant="outline" disabled={githubBusy} onClick={() => void reverifyGithub(selected.id)}>Re-verify GitHub</Button>
                  </div>

                  <div className="space-y-3 rounded-lg border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground">Submission completeness</p>
                      <Badge variant={selected.completeness?.complete ? "success" : "danger"}>
                        {selected.completeness?.complete ? "Fully submitted" : "Incomplete"}
                      </Badge>
                    </div>
                    <p className="text-xs leading-5 text-muted-foreground">
                      Mandatory deliverables: {selected.completeness?.mandatoryDone ?? 0} of {selected.completeness?.mandatoryTotal ?? 4}. The problem-validation evidence PDF is optional.
                    </p>
                    <ul className="divide-y divide-border rounded-md border border-border">
                      {[
                        { label: "GitHub repository URL", done: !!selected.submission?.githubUrl, optional: false },
                        { label: "Design system + UI/UX URL", done: !!selected.submission?.designUrl, optional: false },
                        { label: "Marketing strategy PDF", done: !!selected.deliverableFiles?.marketing, optional: false },
                        { label: "Business document PDF", done: !!selected.deliverableFiles?.business, optional: false },
                        { label: "Problem-validation evidence PDF", done: !!selected.deliverableFiles?.evidence, optional: true },
                      ].map((item) => (
                        <li key={item.label} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                          <span className="text-[0.8125rem] text-muted-foreground">
                            {item.label}
                            {item.optional ? <span className="ml-1.5 text-xs text-muted-foreground">(optional)</span> : null}
                          </span>
                          <Badge variant={item.done ? "success" : "muted"}>{item.done ? "Submitted" : "Not submitted"}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-3 rounded-lg border border-border p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-foreground">GitHub verification</p>
                      {selected.github?.latest ? (
                        <Badge variant={selected.github.latest.status === "verified" ? "success" : selected.github.latest.status === "post_deadline_changes" ? "danger" : selected.github.latest.status === "inconclusive" ? "warning" : selected.github.latest.status === "failed" ? "danger" : "muted"}>
                          {selected.github.latest.status}
                        </Badge>
                      ) : (
                        <Badge variant="muted">no check</Badge>
                      )}
                    </div>
                    <div className="space-y-1 text-sm text-muted-foreground">
                      <p><span className="font-medium text-foreground">Repository:</span> {selected.github?.githubUrl ?? "—"}</p>
                      <p><span className="font-medium text-foreground">Repo identity:</span> {selected.github?.repo ? `${selected.github.repo.owner}/${selected.github.repo.repo}` : "—"}</p>
                      <p><span className="font-medium text-foreground">Installation:</span> {String((selected.github?.latest?.details as Record<string, unknown> | null)?.installationId ?? "Not confirmed")}</p>
                      <p><span className="font-medium text-foreground">Last checked:</span> {selected.github?.latest?.checkedAt ? new Date(selected.github.latest.checkedAt).toLocaleString() : "—"}</p>
                      <p><span className="font-medium text-foreground">Default branch:</span> {String((selected.github?.latest?.details as Record<string, unknown> | null)?.defaultBranch ?? "—")}</p>
                      <p><span className="font-medium text-foreground">Initial SHA (informational):</span> <span className="font-mono text-xs">{selected.github?.latest?.initialSha ?? "—"}</span></p>
                      <p><span className="font-medium text-foreground">Latest seen SHA:</span> <span className="font-mono text-xs">{selected.github?.latest?.finalSha ?? "—"}</span></p>
                      <p><span className="font-medium text-foreground">Reason/evidence:</span> {String((selected.github?.latest?.details as Record<string, unknown> | null)?.evidenceSummary ?? (selected.github?.latest?.details as Record<string, unknown> | null)?.reason ?? "—")}</p>
                    </div>
                    {selected.github?.installationUrl ? (
                      <p className="text-xs text-muted-foreground">App install link (admin-configured): <a className="text-primary underline-offset-4 hover:underline" href={selected.github.installationUrl} target="_blank" rel="noreferrer">{selected.github.installationUrl}</a></p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Set <code>GITHUB_APP_SLUG</code> to show an installation link for teams.</p>
                    )}
                    <div className="grid gap-2">
                      <Label htmlFor="github-review-note">Admin review note (audited)</Label>
                      <Input id="github-review-note" value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Optional note for review outcome" />
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" disabled={githubBusy} onClick={() => void reviewGithub(selected.id, "verified")}>Mark reviewed: verified</Button>
                        <Button size="sm" variant="outline" disabled={githubBusy} onClick={() => void reviewGithub(selected.id, "inconclusive")}>Mark reviewed: inconclusive</Button>
                        <Button size="sm" variant="destructive" disabled={githubBusy} onClick={() => void reviewGithub(selected.id, "post_deadline_changes")}>Mark reviewed: post-deadline</Button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-lg border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground">Evaluation results / score breakdown</p>
                      <Badge variant="outline">Total: {selected.scoreBreakdown?.total ?? 0} / 100</Badge>
                    </div>
                    <div className="overflow-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Criterion</TableHead>
                            <TableHead>Max</TableHead>
                            <TableHead>Points</TableHead>
                            <TableHead>Evaluator role</TableHead>
                            <TableHead>Updated</TableHead>
                            <TableHead>Admin correction</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {([
                            ["business", "Business", 50],
                            ["validation", "Problem validation (evidence)", 5],
                            ["marketing", "Marketing", 20],
                            ["technical", "Technical", 25],
                          ] as const).map(([key, label, max]) => {
                            const row = selected.scoreBreakdown?.scores?.[key] ?? null;
                            const draft = scoreDraft[key] ?? { points: "", comment: "" };
                            return (
                              <TableRow key={key}>
                                <TableCell className="font-medium">{label}</TableCell>
                                <TableCell>{max}</TableCell>
                                <TableCell>{row ? row.points : "—"}</TableCell>
                                <TableCell className="text-muted-foreground">{row?.evaluatorRole ?? "—"}</TableCell>
                                <TableCell className="text-muted-foreground">{row ? new Date(row.updatedAt).toLocaleString() : "—"}</TableCell>
                                <TableCell>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Input className="w-20" type="number" min={0} max={max} value={draft.points} onChange={(e) => setScoreDraft((p) => ({ ...p, [key]: { ...(p[key] ?? { points: "", comment: "" }), points: e.target.value } }))} aria-label={`${label} points`} />
                                    <Button size="sm" variant="outline" disabled={scoreBusy === key} onClick={() => void saveScore(selected.id, key, max)}>{scoreBusy === key ? "Saving…" : "Save"}</Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                    <p className="text-xs text-muted-foreground">Admin corrections are audited. Mentors can only edit their assigned criteria via mentor portal.</p>
                  </div>

                  <div className="max-h-[24rem] overflow-auto rounded-lg border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Registration ID</TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead>Check-in</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selected.participants.map((p) => (
                          <TableRow key={p.id}>
                            <TableCell className="font-mono text-xs">{p.registrationId}</TableCell>
                            <TableCell>{p.firstName} {p.familyName}</TableCell>
                            <TableCell className="text-muted-foreground">
                              <span className="block">{p.checkinStatusRaw || "—"}</span>
                              <span className="block text-xs">{p.checkinAtRaw || ""}{p.checkinMethodRaw ? ` · ${p.checkinMethodRaw}` : ""}</span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <p className="text-xs text-muted-foreground">Check-in metadata is informational only; it does not affect submission eligibility.</p>
                </>
              ) : null}
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
