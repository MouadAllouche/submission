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

      <main className="page-container flex w-full flex-col gap-8 py-12">
        <div className="max-w-2xl space-y-3">
          <h1 className="font-display text-[2.4rem] leading-[1.05] tracking-[-0.03em] text-foreground sm:text-[3rem]">
            Competition rankings
          </h1>
          <p className="text-base leading-7 text-muted-foreground">Official public leaderboard. Scores are shown by category and total.</p>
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
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1.5">
          <CardTitle>Leaderboard</CardTitle>
          <CardDescription>Sorted by total score (highest first). Tied totals share the same rank.</CardDescription>
        </div>
        <Badge variant="success">Published</Badge>
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        {rows.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">No teams available yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Rank</TableHead>
                <TableHead>Team</TableHead>
                <TableHead>Business (50)</TableHead>
                <TableHead>Validation (5)</TableHead>
                <TableHead>Marketing (20)</TableHead>
                <TableHead>Technical (25)</TableHead>
                <TableHead className="pr-5 text-right">Total (100)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={`${row.rank}-${row.teamName}`}>
                  <TableCell className="pl-5 font-mono text-xs text-muted-foreground tabular">{row.rank}</TableCell>
                  <TableCell className="font-medium text-foreground">{row.teamName}</TableCell>
                  <TableCell className="tabular">{row.business}</TableCell>
                  <TableCell className="tabular">{row.validation}</TableCell>
                  <TableCell className="tabular">{row.marketing}</TableCell>
                  <TableCell className="tabular">{row.technical}</TableCell>
                  <TableCell className="pr-5 text-right font-mono font-semibold text-foreground tabular">{row.total}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
