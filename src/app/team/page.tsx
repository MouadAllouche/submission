import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoutButton } from "@/components/participant/logout-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/feedback";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getServerSession } from "@/lib/auth/server-session";
import { prisma } from "@/lib/db";
import {
  formatAlgiers,
  getSubmissionPeriodInfo,
  periodStatusLabel,
  periodStatusMessage,
  type SubmissionPeriodState,
} from "@/lib/submission-period";

function statusBadgeVariant(state: SubmissionPeriodState): "success" | "warning" | "danger" | "muted" | "secondary" {
  switch (state) {
    case "open":
      return "success";
    case "upcoming":
      return "warning";
    case "closed":
      return "danger";
    case "not_activated":
      return "secondary";
    case "not_configured":
      return "muted";
  }
}

const DELIVERABLES = [
  {
    name: "GitHub repository URL",
    kind: "Link",
    detail: "Public repository URL (https://github.com/owner/repo).",
  },
  {
    name: "Design system + UI/UX URL",
    kind: "Link",
    detail: "Valid http(s) link to your design system / UI/UX work.",
  },
  {
    name: "Marketing strategy PDF",
    kind: "PDF",
    detail: "PDF only. Max 20 MiB per file.",
  },
  {
    name: "Business document PDF",
    kind: "PDF",
    detail: "PDF only. Max 20 MiB per file.",
  },
  {
    name: "Problem-validation evidence PDF",
    kind: "PDF",
    detail: "Required and separate from the business document. PDF only. Max 20 MiB per file.",
  },
] as const;

async function TeamPortal() {
  const session = await getServerSession();

  if (!session) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-4 py-10">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Team sign-in required</CardTitle>
            <CardDescription>Sign in with your team code to access your team portal.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link href="/login"><Button>Go to team login</Button></Link>
            <Link href="/guidelines"><Button variant="outline">Read guidelines</Button></Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (session.subjectType !== "team" || !session.teamId) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-4 py-10">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Team portal access only</CardTitle>
            <CardDescription>This page is for team accounts. Staff accounts cannot access the team submission portal.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">If you need to manage the platform, use the appropriate admin area.</p>
          </CardContent>
        </Card>
      </main>
    );
  }

  const [team, period] = await Promise.all([
    prisma.team.findUnique({ where: { id: session.teamId }, select: { id: true, name: true } }),
    getSubmissionPeriodInfo(),
  ]);

  if (!team) {
    // Session references a missing team record; force re-login path by showing safe message.
    redirect("/login");
  }

  const submissionsOpen = period.state === "open";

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

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium tracking-wide text-primary uppercase">Participant portal</p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{team.name}</h1>
            <p className="text-sm text-muted-foreground">Review your submission status and required deliverables.</p>
          </div>
          <Badge variant={statusBadgeVariant(period.state)}>{periodStatusLabel(period.state)}</Badge>
        </div>

        <section className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <Card>
            <CardHeader>
              <CardTitle>Submission period</CardTitle>
              <CardDescription>Server-side status (Africa/Algiers).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="text-muted-foreground">{periodStatusMessage(period.state)}</p>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Opens</dt>
                  <dd className="mt-1 font-medium text-foreground">{formatAlgiers(period.opensAt)}</dd>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Closes</dt>
                  <dd className="mt-1 font-medium text-foreground">{formatAlgiers(period.closesAt)}</dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">
                Times shown in Africa/Algiers. Submissions are available only when the period is configured, activated, and open.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Submission availability</CardTitle>
              <CardDescription>Current team submission state.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="rounded-lg border border-border bg-muted/20 p-4">
                <p className="font-medium text-foreground">Not yet submitted</p>
                <p className="mt-1 text-muted-foreground">
                  No deliverables have been submitted yet. This portal currently shows the required items and their status.
                </p>
              </div>
              {submissionsOpen ? (
                <p className="text-muted-foreground">
                  The submission period is open. Submission actions will be available in the next milestone when upload/link submission is enabled.
                </p>
              ) : (
                <p className="text-muted-foreground">
                  Submission actions are unavailable because the submission period is not open.
                </p>
              )}
            </CardContent>
          </Card>
        </section>

        <Card>
          <CardHeader>
            <CardTitle>Required deliverables</CardTitle>
            <CardDescription>Each team must provide all 5 deliverables. PDF files are limited to 20 MiB per file.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
              <p><span className="font-medium text-foreground">Video evidence:</span> include clickable video URLs inside the Problem-validation evidence PDF, with a short description for each video. Raw video uploads are not required and not supported.</p>
            </div>
            <div className="overflow-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Deliverable</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Requirement</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {DELIVERABLES.map((item) => (
                    <TableRow key={item.name}>
                      <TableCell className="font-medium">{item.name}</TableCell>
                      <TableCell>{item.kind}</TableCell>
                      <TableCell className="text-muted-foreground">{item.detail}</TableCell>
                      <TableCell><Badge variant="muted">Not submitted</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="text-xs text-muted-foreground">
              Limit: 20 MiB per PDF (independent for each PDF). No raw video uploads. Submissions are accepted only while the period is configured, activated, and open.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Submission instructions</CardTitle>
            <CardDescription>What to do before the deadline.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <ul className="list-disc space-y-2 pl-5">
              <li>Confirm the GitHub repository URL and design/UI-UX URL are correct and accessible.</li>
              <li>Prepare the 3 required PDFs: Marketing strategy, Business document, and Problem-validation evidence (separate PDF).</li>
              <li>Keep each PDF at or below 20 MiB. Use clickable links inside the evidence PDF for any video evidence.</li>
              <li>Submit only during the active submission period (Africa/Algiers server-side deadline applies).</li>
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

export default function TeamPortalPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-4 py-10">
          <LoadingState label="Loading team portal…" />
        </main>
      }
    >
      <TeamPortal />
    </Suspense>
  );
}
