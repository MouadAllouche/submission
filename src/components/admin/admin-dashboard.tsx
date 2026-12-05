"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoutButton } from "@/components/participant/logout-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";

type Overview = {
  totalTeams: number;
  submissions: { any: number; fullySubmitted: number; notSubmitted: number };
  period: { state: string; configured: boolean; activated: boolean; opensAt: string | null; closesAt: string | null; timezone: string };
  github: Record<string, number>;
  evaluation: { fullyEvaluated: number; partiallyEvaluated: number; notEvaluated: number; averageTotal: number };
  teams: Array<{ id: string; name: string; business: number | null; validation: number | null; marketing: number | null; technical: number | null; total: number; scoredCount: number }>;
};
type Staff = { id: string; email: string; name: string; role: string; active: boolean; createdAt: string; updatedAt: string };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, credentials: "same-origin" });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error((data as { error?: string }).error || "Request failed.");
  return data;
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v: string): string | null {
  if (!v.trim()) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function AdminDashboard() {
  const { notify } = useToast();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [periodForm, setPeriodForm] = useState({ opensAt: "", closesAt: "", activated: false });
  const [savingPeriod, setSavingPeriod] = useState(false);
  const [newStaff, setNewStaff] = useState({ name: "", email: "", role: "business" });
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [tempPassword, setTempPassword] = useState<{ label: string; password: string } | null>(null);
  const [publication, setPublication] = useState<{ published: boolean; publishedAt: string | null } | null>(null);
  const [publishing, setPublishing] = useState(false);

  async function load() {
    try {
      const [o, s, p] = await Promise.all([
        api<{ overview: Overview }>("/api/admin/overview"),
        api<{ staff: Staff[] }>("/api/admin/staff"),
        api<{ publication: { published: boolean; publishedAt: string | null } }>("/api/admin/rankings/publication"),
      ]);
      setOverview(o.overview);
      setStaff(s.staff);
      setPublication(p.publication);
      setPeriodForm({
        opensAt: toLocalInput(o.overview.period.opensAt),
        closesAt: toLocalInput(o.overview.period.closesAt),
        activated: o.overview.period.activated,
      });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load admin dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async load; setState happens after await
    void load();
  }, []);

  async function savePeriod(e: React.FormEvent) {
    e.preventDefault();
    setSavingPeriod(true);
    try {
      const opensAt = fromLocalInput(periodForm.opensAt);
      const closesAt = fromLocalInput(periodForm.closesAt);
      const data = await api<{ ok: true }>("/api/admin/submission-period", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ opensAt, closesAt, activated: periodForm.activated }),
      });
      void data;
      notify({ title: "Submission period saved", variant: "success" });
      await load();
    } catch (e) {
      notify({ title: "Could not save period", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    } finally {
      setSavingPeriod(false);
    }
  }

  async function createStaff(e: React.FormEvent) {
    e.preventDefault();
    setCreatingStaff(true);
    try {
      const data = await api<{ ok: true; temporaryPassword: string; staff: Staff }>("/api/admin/staff", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(newStaff),
      });
      setTempPassword({ label: `New account ${data.staff.email}`, password: data.temporaryPassword });
      setNewStaff({ name: "", email: "", role: "business" });
      notify({ title: "Staff account created", description: "Temporary password shown once below.", variant: "success" });
      await load();
    } catch (e) {
      notify({ title: "Could not create account", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    } finally {
      setCreatingStaff(false);
    }
  }

  async function resetPassword(staffId: string, email: string) {
    if (!confirm(`Reset password for ${email}? Existing sessions will be revoked.`)) return;
    try {
      const data = await api<{ ok: true; temporaryPassword: string }>("/api/admin/staff/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ staffId }),
      });
      setTempPassword({ label: `Password reset for ${email}`, password: data.temporaryPassword });
      notify({ title: "Password reset", description: "Temporary password shown once below.", variant: "success" });
    } catch (e) {
      notify({ title: "Reset failed", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    }
  }

  async function togglePublication() {
    if (!publication) return;
    setPublishing(true);
    try {
      const data = await api<{ publication: { published: boolean; publishedAt: string | null } }>("/api/admin/rankings/publication", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ published: !publication.published }),
      });
      setPublication(data.publication);
      notify({ title: data.publication.published ? "Rankings published" : "Rankings unpublished", variant: "success" });
    } catch (e) {
      notify({ title: "Could not update rankings", description: e instanceof Error ? e.message : "Try again.", variant: "error" });
    } finally {
      setPublishing(false);
    }
  }

  const p = overview?.period;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <NavBar>
        <NavBarInner>
          <NavBrand><KodikosLogo /><span className="hidden text-sm text-muted-foreground sm:inline">Admin dashboard</span></NavBrand>
          <NavLinks className="hidden md:flex">
            <NavLink href="/admin" active>Overview</NavLink>
            <NavLink href="/admin/teams">Teams</NavLink>
            <NavLink href="/rankings">Public rankings</NavLink>
          </NavLinks>
          <NavSpacer />
          <div className="flex items-center gap-2"><ThemeToggle /><LogoutButton redirectTo="/login" /></div>
        </NavBarInner>
      </NavBar>

      <main className="page-container flex w-full flex-col gap-8 py-10">
        <div className="space-y-2 border-b border-border pb-6">
          <h1 className="font-display text-[2.2rem] leading-[1.05] tracking-[-0.03em] text-foreground sm:text-[2.6rem]">Dashboard overview</h1>
          <p className="max-w-3xl text-sm leading-6 text-muted-foreground">Manage period, mentors, teams, evaluations, and GitHub review. Public leaderboard is not enabled here.</p>
        </div>

        {error ? <ErrorState title="Could not load dashboard" message={error} /> : null}
        {loading || !overview ? <LoadingState label="Loading dashboard…" /> : (
          <>
            <section className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
              <div className="bg-card p-5">
                <p className="text-sm text-muted-foreground">Total teams</p>
                <p className="mt-2 font-mono text-3xl font-medium tracking-[-0.02em] text-foreground tabular">{overview.totalTeams}</p>
              </div>
              <div className="bg-card p-5">
                <p className="text-sm text-muted-foreground">Submissions</p>
                <p className="mt-2 font-mono text-3xl font-medium tracking-[-0.02em] text-foreground tabular">{overview.submissions.fullySubmitted} / {overview.totalTeams}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Fully submitted (2 links + 2 mandatory PDFs; evidence optional). Any activity: {overview.submissions.any}.</p>
              </div>
              <div className="bg-card p-5">
                <p className="text-sm text-muted-foreground">Submission period</p>
                <p className="mt-2 text-xl font-medium text-foreground">{overview.period.state}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{overview.period.activated ? "Activated" : "Not activated"} · {overview.period.timezone}</p>
              </div>
              <div className="bg-card p-5">
                <p className="text-sm text-muted-foreground">Evaluation progress</p>
                <p className="mt-2 font-mono text-3xl font-medium tracking-[-0.02em] text-foreground tabular">{overview.evaluation.fullyEvaluated} / {overview.totalTeams}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Fully scored teams. Avg total: {overview.evaluation.averageTotal} / 100.</p>
              </div>
            </section>

            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>Public rankings publication</CardTitle>
                    <CardDescription>Control whether the public leaderboard is visible. Unpublishing hides it immediately.</CardDescription>
                  </div>
                  <Badge variant={publication?.published ? "success" : "muted"}>{publication?.published ? "Published" : "Unpublished"}</Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                <Button onClick={() => void togglePublication()} disabled={publishing || !publication}>
                  {publishing ? "Saving…" : publication?.published ? "Unpublish rankings" : "Publish rankings"}
                </Button>
                {publication?.publishedAt ? <p className="text-sm text-muted-foreground">Published at: <span className="font-mono text-xs tabular">{new Date(publication.publishedAt).toLocaleString()}</span></p> : <p className="text-sm text-muted-foreground">No public ranking data is exposed until published.</p>}
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Submission period</CardTitle><CardDescription>Configure opening/closing dates and activation. Server-side rules remain enforced.</CardDescription></CardHeader>
                <CardContent>
                  <form className="space-y-4" onSubmit={savePeriod}>
                    <div className="space-y-1.5"><Label htmlFor="opens">Opens at (local)</Label><Input id="opens" type="datetime-local" value={periodForm.opensAt} onChange={(e) => setPeriodForm((p) => ({ ...p, opensAt: e.target.value }))} /></div>
                    <div className="space-y-1.5"><Label htmlFor="closes">Closes at (local)</Label><Input id="closes" type="datetime-local" value={periodForm.closesAt} onChange={(e) => setPeriodForm((p) => ({ ...p, closesAt: e.target.value }))} /></div>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={periodForm.activated} onChange={(e) => setPeriodForm((p) => ({ ...p, activated: e.target.checked }))} /> Activated</label>
                    <p className="text-xs leading-5 text-muted-foreground">Status: {p?.state}. {p?.opensAt ? `Opens: ${new Date(p.opensAt).toLocaleString()}. ` : ""}{p?.closesAt ? `Closes: ${new Date(p.closesAt).toLocaleString()}.` : ""}</p>
                    <Button type="submit" disabled={savingPeriod}>{savingPeriod ? "Saving…" : "Save period"}</Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>GitHub verification summary</CardTitle><CardDescription>Latest check status per team. Manual review/re-verify is available in Team management.</CardDescription></CardHeader>
                <CardContent className="space-y-1 text-sm">
                  {(["verified","pending","inconclusive","post_deadline_changes","failed","no_check"] as const).map((k) => (
                    <div key={k} className="flex items-center justify-between border-b border-border/60 py-2 last:border-0"><span className="text-muted-foreground">{k.replaceAll("_", " ")}</span><Badge variant={k==="verified"?"success":k==="post_deadline_changes"||k==="failed"?"danger":k==="inconclusive"?"warning":"muted"}>{overview.github[k] ?? 0}</Badge></div>
                  ))}
                  <div className="pt-3"><Link className="text-sm font-medium text-primary underline-offset-4 hover:underline" href="/admin/teams">Open team management / GitHub review</Link></div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader><CardTitle>Mentor / staff accounts</CardTitle><CardDescription>Create mentor accounts and reset passwords. Password hashes are never shown.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                {tempPassword ? (
                  <div className="rounded-md border border-primary/25 bg-primary/5 p-3 text-sm">
                    <p className="font-medium text-foreground">{tempPassword.label} (temporary password, shown once)</p>
                    <code className="mt-1 block break-all font-mono text-xs text-foreground">{tempPassword.password}</code>
                  </div>
                ) : null}
                <form className="grid gap-3 md:grid-cols-4" onSubmit={createStaff}>
                  <div className="space-y-1.5"><Label htmlFor="sname">Name</Label><Input id="sname" value={newStaff.name} onChange={(e)=>setNewStaff((p)=>({...p,name:e.target.value}))} /></div>
                  <div className="space-y-1.5"><Label htmlFor="semail">Email</Label><Input id="semail" type="email" value={newStaff.email} onChange={(e)=>setNewStaff((p)=>({...p,email:e.target.value}))} /></div>
                  <div className="space-y-1.5"><Label htmlFor="srole">Role</Label>
                    <select id="srole" className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring" value={newStaff.role} onChange={(e)=>setNewStaff((p)=>({...p,role:e.target.value}))}>
                      <option value="business">Business mentor</option>
                      <option value="marketing">Marketing mentor</option>
                      <option value="technical">Technical mentor</option>
                    </select>
                  </div>
                  <div className="flex items-end"><Button type="submit" disabled={creatingStaff} className="w-full">{creatingStaff?"Creating…":"Create account"}</Button></div>
                </form>
                <div className="overflow-auto rounded-md border border-border">
                  <Table>
                    <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead>Active</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {staff.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell className="font-medium text-foreground">{s.name}</TableCell>
                          <TableCell className="text-muted-foreground">{s.email}</TableCell>
                          <TableCell>{s.role}</TableCell>
                          <TableCell>{s.active ? "Yes" : "No"}</TableCell>
                          <TableCell><Button size="sm" variant="outline" onClick={() => void resetPassword(s.id, s.email)}>Reset password</Button></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Evaluation overview</CardTitle><CardDescription>Per-team score breakdown and totals (out of 100). Use Team management for detailed inspection/corrections.</CardDescription></CardHeader>
              <CardContent>
                {overview.teams.length === 0 ? <EmptyState title="No teams yet" description="Import teams to see evaluation progress." /> : (
                  <div className="overflow-auto rounded-md border border-border">
                    <Table>
                      <TableHeader><TableRow><TableHead>Team</TableHead><TableHead>Business (50)</TableHead><TableHead>Validation (5)</TableHead><TableHead>Marketing (20)</TableHead><TableHead>Technical (25)</TableHead><TableHead>Total</TableHead><TableHead>Progress</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {overview.teams.map((t) => (
                          <TableRow key={t.id}>
                            <TableCell className="font-medium text-foreground">{t.name}</TableCell>
                            <TableCell className="tabular">{t.business ?? "—"}</TableCell>
                            <TableCell className="tabular">{t.validation ?? "—"}</TableCell>
                            <TableCell className="tabular">{t.marketing ?? "—"}</TableCell>
                            <TableCell className="tabular">{t.technical ?? "—"}</TableCell>
                            <TableCell className="font-mono tabular">{t.total} / 100</TableCell>
                            <TableCell><Badge variant={t.scoredCount===4?"success":t.scoredCount>0?"warning":"muted"}>{t.scoredCount}/4</Badge></TableCell>
                            <TableCell><Link className="text-sm font-medium text-primary underline-offset-4 hover:underline" href={`/admin/teams?team=${t.id}`}>Manage</Link></TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
