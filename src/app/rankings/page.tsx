import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/feedback";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getPublicLeaderboard, getRankingPublicationState } from "@/lib/rankings";

export const metadata: Metadata = {
  title: "Rankings | Kodikos",
  description: "Public competition rankings.",
};

async function RankingsContent() {
  await connection();
  const publication = await getRankingPublicationState();
  if (!publication.published) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Rankings not published yet</CardTitle>
          <CardDescription>The leaderboard will appear here once the administrators publish it.</CardDescription>
        </CardHeader>
        <CardContent>
          <Badge variant="muted">Temporarily unavailable</Badge>
        </CardContent>
      </Card>
    );
  }
  return <PublishedLeaderboard />;
}

export default function RankingsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <NavBar>
        <NavBarInner>
          <NavBrand><KodikosLogo /><span className="hidden text-sm text-muted-foreground sm:inline">Rankings</span></NavBrand>
          <NavLinks className="hidden md:flex">
            <NavLink href="/guidelines">Guidelines</NavLink>
            <NavLink href="/rankings" active>Rankings</NavLink>
          </NavLinks>
          <NavSpacer />
          <div className="flex items-center gap-2"><ThemeToggle /></div>
        </NavBarInner>
      </NavBar>

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="space-y-1">
          <p className="text-sm font-medium tracking-wide text-primary uppercase">Kodikos</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Competition rankings</h1>
          <p className="text-sm text-muted-foreground">Official public leaderboard. Scores are shown by category and total.</p>
        </div>

        <Suspense fallback={<LoadingState label="Loading rankings…" />}>
          <RankingsContent />
        </Suspense>
      </main>
    </div>
  );
}

async function PublishedLeaderboard() {
  const rows = await getPublicLeaderboard();
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Leaderboard</CardTitle>
            <CardDescription>Sorted by total score (highest first). Tied totals share the same rank.</CardDescription>
          </div>
          <Badge variant="success">Published</Badge>
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No teams available yet.</p>
        ) : (
          <div className="overflow-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rank</TableHead>
                  <TableHead>Team</TableHead>
                  <TableHead>Business (50)</TableHead>
                  <TableHead>Validation (5)</TableHead>
                  <TableHead>Marketing (20)</TableHead>
                  <TableHead>Technical (25)</TableHead>
                  <TableHead>Total (100)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={`${row.rank}-${row.teamName}`}>
                    <TableCell className="font-medium">{row.rank}</TableCell>
                    <TableCell className="font-medium">{row.teamName}</TableCell>
                    <TableCell>{row.business}</TableCell>
                    <TableCell>{row.validation}</TableCell>
                    <TableCell>{row.marketing}</TableCell>
                    <TableCell>{row.technical}</TableCell>
                    <TableCell className="font-semibold">{row.total}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
