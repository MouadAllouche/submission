import Link from "next/link";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoutButton } from "@/components/participant/logout-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { MentorRole, MentorTeamDetail, MentorTeamListItem } from "@/lib/mentor/data";
import { MentorScoreForm, type ScoreItem } from "@/components/mentor/score-form";

function roleLabel(role: MentorRole) {
  switch (role) {
    case "business": return "Business mentor";
    case "marketing": return "Marketing mentor";
    case "technical": return "Technical mentor";
  }
}

function roleHome(role: MentorRole) { return `/mentor/${role}`; }

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Algiers", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

function fmtBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function githubStatusBadge(status: string | null | undefined) {
  switch (status) {
    case "verified": return <Badge variant="success">Verified</Badge>;
    case "post_deadline_changes": return <Badge variant="danger">Post-deadline changes detected</Badge>;
    case "inconclusive": return <Badge variant="warning">Inconclusive</Badge>;
    case "failed": return <Badge variant="danger">Verification failed</Badge>;
    case "pending":
    default: return <Badge variant="muted">Pending verification</Badge>;
  }
}

function submissionAvailability(item: MentorTeamListItem, role: MentorRole) {
  if (role === "business") {
    const n = [item.businessFile, item.evidenceFile].filter(Boolean).length;
    return <Badge variant={n === 2 ? "success" : n > 0 ? "warning" : "muted"}>{n}/2 documents</Badge>;
  }
  if (role === "marketing") {
    const n = [item.designUrl, item.marketingFile].filter(Boolean).length;
    return <Badge variant={n === 2 ? "success" : n > 0 ? "warning" : "muted"}>{n}/2 items</Badge>;
  }
  return githubStatusBadge(item.githubStatus);
}

export function MentorDashboardShell({ role, title, description, search, children }: { role: MentorRole; title: string; description: string; search?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <NavBar>
        <NavBarInner>
          <NavBrand>
            <KodikosLogo />
            <span className="hidden text-sm text-muted-foreground sm:inline">{roleLabel(role)}</span>
          </NavBrand>
          <NavLinks className="hidden md:flex">
            <NavLink href={roleHome(role)} active>Dashboard</NavLink>
          </NavLinks>
          <NavSpacer />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LogoutButton redirectTo="/mentor/login" />
          </div>
        </NavBarInner>
      </NavBar>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="space-y-1">
          <p className="text-sm font-medium tracking-wide text-primary uppercase">{roleLabel(role)}</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Teams</CardTitle>
            <CardDescription>Search teams by name. Only resources permitted for your role are shown.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="flex gap-2" action={roleHome(role)} method="get">
              <Input name="q" defaultValue={search ?? ""} placeholder="Search by team name" aria-label="Search by team name" />
              <Button type="submit" variant="outline">Search</Button>
            </form>
            {children}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

export function MentorTeamTable({ role, items }: { role: MentorRole; items: MentorTeamListItem[] }) {
  if (items.length === 0) return <EmptyState title="No teams found" description="No teams match this search, or no teams have been imported yet." />;
  return (
    <div className="overflow-auto rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Team</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Last submission update</TableHead>
            <TableHead>Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="font-medium">{item.name}</TableCell>
              <TableCell>{submissionAvailability(item, role)}</TableCell>
              <TableCell className="text-muted-foreground">{fmtDate(item.submissionUpdatedAt)}</TableCell>
              <TableCell><Link href={`${roleHome(role)}/${item.id}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">View details</Link></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function MentorTeamDetailView({ role, item, scores }: { role: MentorRole; item: MentorTeamDetail; scores: ScoreItem[] }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <NavBar>
        <NavBarInner>
          <NavBrand>
            <KodikosLogo />
            <span className="hidden text-sm text-muted-foreground sm:inline">{roleLabel(role)}</span>
          </NavBrand>
          <NavLinks className="hidden md:flex">
            <NavLink href={roleHome(role)}>Dashboard</NavLink>
          </NavLinks>
          <NavSpacer />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LogoutButton redirectTo="/mentor/login" />
          </div>
        </NavBarInner>
      </NavBar>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="space-y-2">
          <Link href={roleHome(role)} className="text-sm text-primary underline-offset-4 hover:underline">← Back to teams</Link>
          <p className="text-sm font-medium tracking-wide text-primary uppercase">{roleLabel(role)}</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{item.name}</h1>
          <p className="text-sm text-muted-foreground">Last submission update: {fmtDate(item.submissionUpdatedAt)}</p>
        </div>

        {role === "business" ? <BusinessDetail item={item} /> : null}
        {role === "marketing" ? <MarketingDetail item={item} /> : null}
        {role === "technical" ? <TechnicalDetail item={item} /> : null}

        <MentorScoreForm
          teamId={item.id}
          criteria={role === "business" ? ["business", "validation"] : role === "marketing" ? ["marketing"] : ["technical"]}
          initialScores={scores}
        />
      </main>
    </div>
  );
}

function FileCard({ title, description, file }: { title: string; description: string; file: { id: string; originalFilename: string; sizeBytes: number; uploadedAt: string } | null | undefined }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {file ? (
          <>
            <p><span className="font-medium text-foreground">Status:</span> <Badge variant="success">Submitted</Badge></p>
            <p className="text-muted-foreground">File: {file.originalFilename}</p>
            <p className="text-muted-foreground">Size: {fmtBytes(file.sizeBytes)}</p>
            <p className="text-muted-foreground">Uploaded: {fmtDate(file.uploadedAt)}</p>
            <a className="inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline" href={`/api/files/${file.id}`} target="_blank" rel="noreferrer">Download PDF</a>
          </>
        ) : (
          <p className="text-muted-foreground"><Badge variant="muted">Not submitted</Badge></p>
        )}
      </CardContent>
    </Card>
  );
}

function BusinessDetail({ item }: { item: MentorTeamDetail }) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <FileCard title="Business document" description="Business document PDF submitted by the team." file={item.businessFile} />
      <FileCard title="Problem-validation evidence" description="Evidence PDF used to assess whether the problem actually exists (separate from the business document)." file={item.evidenceFile} />
    </div>
  );
}

function MarketingDetail({ item }: { item: MentorTeamDetail }) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Design system + UI/UX URL</CardTitle>
          <CardDescription>Submitted design link.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {item.designUrl ? (
            <>
              <Badge variant="success">Submitted</Badge>
              <p className="break-all"><a className="text-primary underline-offset-4 hover:underline" href={item.designUrl} target="_blank" rel="noreferrer">{item.designUrl}</a></p>
            </>
          ) : (
            <Badge variant="muted">Not submitted</Badge>
          )}
        </CardContent>
      </Card>
      <FileCard title="Marketing strategy PDF" description="Marketing strategy submitted by the team." file={item.marketingFile} />
    </div>
  );
}

function TechnicalDetail({ item }: { item: MentorTeamDetail }) {
  const latest = item.github?.latest ?? null;
  const repo = item.github?.repo ?? item.githubRepo ?? null;
  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>GitHub repository</CardTitle>
          <CardDescription>Repository and verification evidence (read-only). Initial SHA is informational only.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p><span className="font-medium text-foreground">Repository URL:</span> {item.githubUrl ? <a className="break-all text-primary underline-offset-4 hover:underline" href={item.githubUrl} target="_blank" rel="noreferrer">{item.githubUrl}</a> : <span className="text-muted-foreground">Not submitted</span>}</p>
          <p><span className="font-medium text-foreground">Owner / repo:</span> {repo ? <span>{repo.owner} / {repo.repo}</span> : <span className="text-muted-foreground">—</span>}</p>
          <p><span className="font-medium text-foreground">App installation:</span> {typeof latest?.installationId === "number" ? <span>Installation #{latest.installationId} (confirmed in last check)</span> : <span className="text-muted-foreground">Not confirmed / not installed</span>}</p>
          <p><span className="font-medium text-foreground">Verification status:</span> {githubStatusBadge(latest?.status)}</p>
          <p><span className="font-medium text-foreground">Last verification:</span> <span className="text-muted-foreground">{fmtDate(latest?.checkedAt)}</span></p>
          <p><span className="font-medium text-foreground">Default branch:</span> <span className="text-muted-foreground">{latest?.defaultBranch ?? "—"}</span></p>
          <p><span className="font-medium text-foreground">Initial SHA (informational):</span> <span className="font-mono text-xs text-muted-foreground">{latest?.initialSha ?? "—"}</span></p>
          <p><span className="font-medium text-foreground">Latest SHA seen:</span> <span className="font-mono text-xs text-muted-foreground">{latest?.finalSha ?? "—"}</span></p>
          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <p className="font-medium text-foreground">Verification explanation</p>
            <p className="mt-1 text-muted-foreground">{latest?.evidenceSummary ?? latest?.reason ?? "No verification has been recorded yet."}</p>
            <p className="mt-2 text-xs text-muted-foreground">Initial-to-closing SHA changes are not violations. Only confirmed repository activity after closing is a violation. Inconclusive means evidence is missing/unavailable and is not an automatic penalty.</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Activity evidence</CardTitle>
          <CardDescription>Server-observed activity evidence (when available). No raw webhook payloads or secrets are shown.</CardDescription>
        </CardHeader>
        <CardContent>
          {latest?.postDeadlineActivity && latest.postDeadlineActivity.length > 0 ? (
            <div className="overflow-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp (server)</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Ref</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Before → After</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {latest.postDeadlineActivity.map((a, idx) => (
                    <TableRow key={`${a.id}-${idx}`}>
                      <TableCell className="text-muted-foreground">{fmtDate(a.timestamp)}</TableCell>
                      <TableCell>{a.activityType || "—"}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{a.ref ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{a.actorLogin ?? "—"}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{(a.before ?? "—").slice(0, 7)} → {(a.after ?? "—").slice(0, 7)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <EmptyState title="No post-deadline activity evidence" description="No post-deadline activity items were recorded in the latest verification result. This does not by itself prove verification unless status is Verified." />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
