import Link from "next/link";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";

function InlineCode({ children }: { children: React.ReactNode }) {
  return <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">{children}</code>;
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-5 border-t border-border py-8 md:grid-cols-[0.36fr_0.64fr] md:gap-12">
      <div className="space-y-2">
        <h2 className="font-display text-2xl leading-tight tracking-[-0.02em] text-foreground">{title}</h2>
        <p className="text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      <div className="space-y-3 text-sm leading-7 text-muted-foreground">{children}</div>
    </section>
  );
}

export default function GuidelinesPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <NavBar>
        <NavBarInner>
          <NavBrand>
            <KodikosLogo />
            <span className="hidden text-sm text-muted-foreground sm:inline">Submission Platform</span>
          </NavBrand>
          <NavLinks className="hidden md:flex">
            <NavLink href="/">Home</NavLink>
            <NavLink href="/guidelines" active>Guidelines</NavLink>
            <NavLink href="/login">Team login</NavLink>
          </NavLinks>
          <NavSpacer />
          <ThemeToggle />
        </NavBarInner>
      </NavBar>

      <main className="document-container flex w-full flex-col gap-8 py-12 sm:py-16">
        <div className="space-y-4">
          <Badge variant="secondary">Official submission rules</Badge>
          <h1 className="font-display text-[2.6rem] leading-[1.05] tracking-[-0.03em] text-foreground sm:text-[3.2rem]">
            Submission guidelines
          </h1>
          <p className="max-w-2xl text-base leading-7 text-muted-foreground">
            Read these rules before submitting. Each team submits once using its shared team code. There are no
            per-participant accounts.
          </p>
        </div>

        <div className="mt-4">
          <Section title="1. Who submits" description="Team access and code handling.">
            <p>Each team uses one <strong className="font-medium text-foreground">shared team code</strong> to access the team portal.</p>
            <p>Team codes are <strong className="font-medium text-foreground">case-sensitive and hyphen-sensitive</strong>. Enter the exact code after normal trimming of surrounding spaces and removal of invisible direction marks (U+200E/U+200F) only.</p>
            <p>Keep your team code private. The platform does not reveal whether a code exists through error messages.</p>
          </Section>

          <Section title="2. Required deliverables (4 mandatory + 1 optional)" description="Four deliverables are mandatory for a complete submission. The problem-validation evidence PDF is optional.">
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-[0.8125rem] font-medium text-muted-foreground">
                    <th className="px-3 py-2.5 font-medium">#</th>
                    <th className="px-3 py-2.5 font-medium">Deliverable</th>
                    <th className="px-3 py-2.5 font-medium">Form</th>
                    <th className="px-3 py-2.5 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody className="[&_td]:px-3 [&_td]:py-2.5 [&_tr]:border-b [&_tr]:border-border [&_tr:last-child]:border-0">
                  <tr><td className="font-mono text-xs text-muted-foreground">1</td><td className="font-medium text-foreground">GitHub repository URL</td><td>Link</td><td>Required. Use a valid <InlineCode>https://github.com/owner/repo</InlineCode> URL.</td></tr>
                  <tr><td className="font-mono text-xs text-muted-foreground">2</td><td className="font-medium text-foreground">Design system + UI/UX URL</td><td>Link</td><td>Required. Use a valid <InlineCode>http(s)</InlineCode> URL.</td></tr>
                  <tr><td className="font-mono text-xs text-muted-foreground">3</td><td className="font-medium text-foreground">Marketing strategy</td><td>PDF</td><td>Required. PDF only, max 20 MiB.</td></tr>
                  <tr><td className="font-mono text-xs text-muted-foreground">4</td><td className="font-medium text-foreground">Business document</td><td>PDF</td><td>Required. PDF only, max 20 MiB.</td></tr>
                  <tr><td className="font-mono text-xs text-muted-foreground">5</td><td className="font-medium text-foreground">Problem-validation evidence</td><td>PDF</td><td>Optional and separate from the business document. PDF only, max 20 MiB.</td></tr>
                </tbody>
              </table>
            </div>
            <p>Only these deliverables are accepted. A team may save an incomplete submission while the period is open, but incomplete submissions (missing a mandatory deliverable) are flagged to staff.</p>
          </Section>

          <Section title="3. PDF rules" description="Limits and validation.">
            <p><strong className="font-medium text-foreground">Format:</strong> PDF only. A file that is not a valid PDF is rejected even if it is named <InlineCode>.pdf</InlineCode>.</p>
            <p><strong className="font-medium text-foreground">Size:</strong> Maximum <strong className="font-medium text-foreground">20 MiB</strong> (20,971,520 bytes) <strong className="font-medium text-foreground">per PDF</strong>, applied independently to each PDF (including the optional evidence PDF). There is no aggregate limit. Files larger than 20 MiB are rejected.</p>
            <p><strong className="font-medium text-foreground">Upload:</strong> one authenticated upload per file. Chunked or resumable uploads are not supported.</p>
            <p><strong className="font-medium text-foreground">Replacement:</strong> while the period is open, a PDF can be replaced. A failed or interrupted upload must leave the previous valid file untouched.</p>
          </Section>

          <Section title="4. Problem-validation evidence" description="What the evidence PDF should contain.">
            <p>The evidence PDF is optional. It demonstrates that the problem your team solves actually exists. It may include research, laws/regulations, statistics/reports, surveys, system logs, screenshots, or other credible material.</p>
            <p><strong className="font-medium text-foreground">Video evidence:</strong> include clickable video URLs inside the evidence PDF, each with a short description of what it shows. <strong className="font-medium text-foreground">Raw video uploads are not required and not supported.</strong></p>
            <p>The evidence PDF is separate from the business document. Uploading it does not award points by itself; it is evaluated by the Business mentor for the validation score.</p>
          </Section>

          <Section title="5. Submission period" description="When you can submit.">
            <p>The administrator sets opening and closing times (displayed in <strong className="font-medium text-foreground">Africa/Algiers</strong> time) and activates the period.</p>
            <p><strong className="font-medium text-foreground">Submissions are disabled until the period is both configured and activated.</strong></p>
            <p>Teams may edit links and replace PDFs while the period is open. After closing (server time), submissions are locked automatically.</p>
          </Section>

          <Section title="6. GitHub deadline rule" description="Important for repository changes.">
            <p>Commits and pushes <strong className="font-medium text-foreground">before</strong> the closing time are allowed. A changed commit SHA between initial submission and the deadline is never a violation.</p>
            <p>The platform records repository state at closing. A violation is only repository activity whose server-provided timestamp is <strong className="font-medium text-foreground">after</strong> closing.</p>
            <p>The repository owner must install the Kodikos GitHub App before closing. If it is not installed, or verification is unavailable/unreliable, the result is <strong className="font-medium text-foreground">Inconclusive</strong> (not an automatic penalty).</p>
          </Section>

          <Section title="7. Scores and ranking" description="Visibility.">
            <p>Scores and rankings are visible to participants only after the administrator publishes them.</p>
            <p>Total score is out of 100: Business 50 + Validation 5 + Marketing 20 + Technical 25. Ties share a rank.</p>
          </Section>

          <Section title="8. Not supported" description="Out of scope / rejected.">
            <ul className="list-disc space-y-1 pl-5">
              <li>Non-PDF uploads, raw video files, archives, or executables.</li>
              <li>Chunked or resumable uploads.</li>
              <li>Per-participant team accounts.</li>
              <li>Submissions after closing, or any client-side bypass of period/size checks.</li>
            </ul>
          </Section>
        </div>

        <div className="flex flex-wrap gap-3 border-t border-border pt-8">
          <Link href="/login"><Button>Go to team login</Button></Link>
          <Link href="/"><Button variant="outline">Back to home</Button></Link>
        </div>
      </main>
    </div>
  );
}
