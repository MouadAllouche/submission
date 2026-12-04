import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getServerSession } from "@/lib/auth/server-session";
import { getMentorTeamDetail } from "@/lib/mentor/data";
import { getOwnScoresForRole } from "@/lib/scoring";
import { MentorTeamDetailView } from "@/components/mentor/mentor-dashboard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/feedback";

async function PageContent({ params }: { params: Promise<{ teamId: string }> }) {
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
            <p className="text-sm text-muted-foreground">This area is restricted.</p>
            <a className="inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline" href="/mentor/login">Go to staff login</a>
          </CardContent>
        </Card>
      </main>
    );
  }
  const { teamId } = await params;
  const item = await getMentorTeamDetail("marketing", teamId);
  if (!item) notFound();
  const scores = await getOwnScoresForRole(teamId, "marketing");
  return <MentorTeamDetailView role="marketing" item={item} scores={scores} />;
}

export default function MarketingTeamDetailPage({ params }: { params: Promise<{ teamId: string }> }) {
  return (
    <Suspense fallback={<main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-4 py-10"><LoadingState label="Loading…" /></main>}>
      <PageContent params={params} />
    </Suspense>
  );
}
