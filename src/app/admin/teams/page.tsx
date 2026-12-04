import { Suspense } from "react";
import { getServerSession } from "@/lib/auth/server-session";
import { AdminTeamsManager } from "@/components/admin/admin-teams-manager";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/feedback";

async function AdminTeamsGate() {
  const session = await getServerSession();

  if (!session || session.subjectType !== "staff" || session.role !== "admin") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-4 py-10">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Admin access required</CardTitle>
            <CardDescription>
              Sign in as an administrator to manage teams and CSV imports.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              This area is restricted. Team and mentor accounts do not have access.
            </p>
          </CardContent>
        </Card>
      </main>
    );
  }

  return <AdminTeamsManager />;
}

export default function AdminTeamsPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-4 py-10">
          <LoadingState label="Loading…" />
        </main>
      }
    >
      <AdminTeamsGate />
    </Suspense>
  );
}
