import Link from "next/link";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";

const deliverables = [
  "GitHub repository URL",
  "Design system + UI/UX URL",
  "Marketing strategy PDF",
  "Business document PDF",
  "Problem-validation evidence PDF (optional)",
];

const steps = [
  {
    title: "1. Read the rules",
    description: "Understand what is required before the deadline.",
    body: "The guidelines explain the deliverables, PDF limits, deadline rule, and submission period behavior.",
  },
  {
    title: "2. Sign in with your team code",
    description: "Use the shared code provided to your team.",
    body: "Team codes are case-sensitive and hyphen-sensitive. Keep your code private.",
  },
  {
    title: "3. Check your portal",
    description: "See your team status and submission requirements.",
    body: "Your portal shows the period status, required deliverables, and what still needs to be submitted.",
  },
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

      <main className="page-container flex w-full flex-col gap-14 py-12 sm:py-16">
        <section className="grid gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:items-start">
          <div className="max-w-2xl space-y-6">
            <Badge variant="secondary">Kodikos competition</Badge>
            <h1 className="font-display text-[2.85rem] leading-[1.02] tracking-[-0.03em] text-foreground sm:text-[3.6rem]">
              Kodikos Submission Platform
            </h1>
            <p className="max-w-xl text-lg leading-8 text-muted-foreground">
              Submit your team&apos;s deliverables, review the official guidelines, and track your submission
              status in one place. Use the shared team code provided by the organizers to access your team space.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/login"><Button>Team login</Button></Link>
              <Link href="/guidelines"><Button variant="outline">Read guidelines</Button></Link>
            </div>
          </div>

          <Card className="overflow-hidden rounded-xl">
            <CardHeader className="flex-row items-baseline justify-between gap-4 border-b border-border pb-4">
              <div className="space-y-1.5">
                <CardTitle>What to prepare</CardTitle>
                <CardDescription>Each team submits four mandatory deliverables; the evidence PDF is optional.</CardDescription>
              </div>
              <span className="font-mono text-xs text-muted-foreground tabular">05</span>
            </CardHeader>
            <ul className="divide-y divide-border">
              {deliverables.map((item, index) => (
                <li key={item} className="flex items-baseline gap-4 px-5 py-3.5">
                  <span className="font-mono text-xs text-primary tabular">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="text-sm font-medium leading-6 text-foreground">{item}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>

        <section aria-label="How it works" className="rule-section pt-8">
          <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-3">
            {steps.map((step) => (
              <div key={step.title} className="bg-card p-6">
                <CardTitle className="text-base">{step.title}</CardTitle>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.description}</p>
                <p className="mt-4 text-sm leading-6 text-muted-foreground">{step.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
