import Link from "next/link";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";

const deliverables = [
  "GitHub repository URL",
  "Design system + UI/UX URL",
  "Marketing strategy PDF",
  "Business document PDF",
  "Problem-validation evidence PDF",
];

export default function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <NavBar>
        <NavBarInner>
          <NavBrand>
            <KodikosLogo />
            <span className="hidden text-sm text-muted-foreground sm:inline">Submission Platform</span>
          </NavBrand>
          <NavLinks className="hidden md:flex">
            <NavLink href="/" active>Home</NavLink>
            <NavLink href="/guidelines">Guidelines</NavLink>
            <NavLink href="/login">Team login</NavLink>
          </NavLinks>
          <NavSpacer />
          <ThemeToggle />
        </NavBarInner>
      </NavBar>

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
        <section className="grid gap-8 rounded-2xl border border-border bg-card p-6 sm:p-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-5">
            <Badge variant="secondary">Kodikos competition</Badge>
            <p className="text-sm font-medium tracking-wide text-primary uppercase">Participant portal</p>
            <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Kodikos Submission Platform
            </h1>
            <p className="max-w-2xl text-base leading-7 text-muted-foreground">
              Submit your team&apos;s deliverables, review the official guidelines, and track your submission
              status in one place. Use the shared team code provided by the organizers to access your team space.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/login"><Button>Team login</Button></Link>
              <Link href="/guidelines"><Button variant="outline">Read guidelines</Button></Link>
            </div>
          </div>

          <Card className="bg-background">
            <CardHeader>
              <CardTitle>What to prepare</CardTitle>
              <CardDescription>Each team submits exactly 5 deliverables.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm text-muted-foreground">
                {deliverables.map((item, index) => (
                  <li key={item} className="flex gap-3">
                    <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-primary">
                      {index + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>1. Read the rules</CardTitle>
              <CardDescription>Understand what is required before the deadline.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              The guidelines explain the deliverables, PDF limits, deadline rule, and submission period behavior.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>2. Sign in with your team code</CardTitle>
              <CardDescription>Use the shared code provided to your team.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Team codes are case-sensitive and hyphen-sensitive. Keep your code private.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>3. Check your portal</CardTitle>
              <CardDescription>See your team status and submission requirements.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Your portal shows the period status, required deliverables, and what still needs to be submitted.
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
