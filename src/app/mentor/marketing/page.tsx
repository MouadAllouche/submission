import { Suspense } from "react";
import { getServerSession } from "@/lib/auth/server-session";
import { listMentorTeams } from "@/lib/mentor/data";
import { MentorDashboardShell, MentorTeamTable } from "@/components/mentor/mentor-dashboard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/feedback";

async function PageContent({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await getServerSession();
  if (!session || session.subjectType !== "staff" || session.role !== "marketing") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-4 py-10">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Access required</CardTitle>
            <CardDescription>Sign in with an authorized marketing mentor account to view this page.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">This area is restricted. Team accounts and other staff roles do not have access.</p>
            <a className="inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline" href="/mentor/login">Go to staff login</a>
          </CardContent>
        </Card>
      </main>
    );
  }

  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const items = await listMentorTeams("marketing", q);
  return (
    <MentorDashboardShell
      role="marketing"
      title="Marketing submissions"
      description="Review each team's design/UI/UX link and marketing strategy PDF. Scores and evaluation forms are not available in this milestone."
      search={q}
    >
      <MentorTeamTable role="marketing" items={items} />
    </MentorDashboardShell>
  );
}

export default function MarketingMentorPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return (
    <Suspense fallback={<main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-4 py-10"><LoadingState label="Loading…" /></main>}>
      <PageContent searchParams={searchParams} />
    </Suspense>
  );
}
