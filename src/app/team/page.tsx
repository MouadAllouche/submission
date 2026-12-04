import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { getServerSession } from "@/lib/auth/server-session";
import { prisma } from "@/lib/db";
import {
  formatAlgiers,
  getSubmissionPeriodInfo,
  periodStatusLabel,
  periodStatusMessage,
} from "@/lib/submission-period";
import { getTeamSubmissionStatus } from "@/lib/upload/submission-service";
import { TeamPortalClient } from "@/components/participant/team-portal-client";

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

  const [team, period, submission] = await Promise.all([
    prisma.team.findUnique({ where: { id: session.teamId }, select: { id: true, name: true } }),
    getSubmissionPeriodInfo(),
    getTeamSubmissionStatus(session.teamId),
  ]);

  if (!team) {
    redirect("/login");
  }

  return (
    <TeamPortalClient
      teamName={team.name}
      initialStatus={submission}
      period={{
        state: period.state,
        label: periodStatusLabel(period.state),
        message: periodStatusMessage(period.state),
        opensAtLabel: formatAlgiers(period.opensAt),
        closesAtLabel: formatAlgiers(period.closesAt),
      }}
    />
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
