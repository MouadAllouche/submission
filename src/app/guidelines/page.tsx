import Link from "next/link";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";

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

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10 sm:px-6">
        <div className="space-y-3">
          <Badge variant="secondary">Official submission rules</Badge>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Submission guidelines</h1>
          <p className="max-w-3xl text-base leading-7 text-muted-foreground">
            Read these rules before submitting. Each team submits once using its shared team code. There are no
            per-participant accounts.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>1. Who submits</CardTitle>
            <CardDescription>Team access and code handling.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p>Each team uses one <strong className="text-foreground">shared team code</strong> to access the team portal.</p>
            <p>Team codes are <strong className="text-foreground">case-sensitive and hyphen-sensitive</strong>. Enter the exact code after normal trimming of surrounding spaces and removal of invisible direction marks (U+200E/U+200F) only.</p>
            <p>Keep your team code private. The platform does not reveal whether a code exists through error messages.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Required deliverables (exactly 5)</CardTitle>
            <CardDescription>All five are required for a complete submission.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-6 text-muted-foreground">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">Deliverable</th>
                    <th className="py-2 pr-3">Form</th>
                    <th className="py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="[&_td]:py-2 [&_td]:pr-3 [&_tr]:border-b [&_tr]:border-border">
                  <tr><td>1</td><td className="font-medium text-foreground">GitHub repository URL</td><td>Link</td><td>Use a valid <code className="rounded bg-muted px-1">https://github.com/owner/repo</code> URL.</td></tr>
                  <tr><td>2</td><td className="font-medium text-foreground">Design system + UI/UX URL</td><td>Link</td><td>Use a valid <code className="rounded bg-muted px-1">http(s)</code> URL.</td></tr>
                  <tr><td>3</td><td className="font-medium text-foreground">Marketing strategy</td><td>PDF</td><td>PDF only, max 20 MiB.</td></tr>
                  <tr><td>4</td><td className="font-medium text-foreground">Business document</td><td>PDF</td><td>PDF only, max 20 MiB.</td></tr>
                  <tr><td>5</td><td className="font-medium text-foreground">Problem-validation evidence</td><td>PDF</td><td>Required and separate from the business document. PDF only, max 20 MiB.</td></tr>
                </tbody>
              </table>
            </div>
            <p>Only these deliverables are accepted. A team may save an incomplete submission while the period is open, but incomplete submissions are flagged to staff.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>3. PDF rules</CardTitle>
            <CardDescription>Limits and validation.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p><strong className="text-foreground">Format:</strong> PDF only. A file that is not a valid PDF is rejected even if it is named <code className="rounded bg-muted px-1">.pdf</code>.</p>
            <p><strong className="text-foreground">Size:</strong> Maximum <strong className="text-foreground">20 MiB</strong> (20,971,520 bytes) <strong className="text-foreground">per PDF</strong>, applied independently to each of the three PDFs. There is no aggregate limit. Files larger than 20 MiB are rejected.</p>
            <p><strong className="text-foreground">Upload:</strong> one authenticated upload per file. Chunked or resumable uploads are not supported.</p>
            <p><strong className="text-foreground">Replacement:</strong> while the period is open, a PDF can be replaced. A failed or interrupted upload must leave the previous valid file untouched.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>4. Problem-validation evidence</CardTitle>
            <CardDescription>What the evidence PDF should contain.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p>The evidence PDF demonstrates that the problem your team solves actually exists. It may include research, laws/regulations, statistics/reports, surveys, system logs, screenshots, or other credible material.</p>
            <p><strong className="text-foreground">Video evidence:</strong> include clickable video URLs inside the evidence PDF, each with a short description of what it shows. <strong className="text-foreground">Raw video uploads are not required and not supported.</strong></p>
            <p>The evidence PDF is separate from the business document. Uploading it does not award points by itself; it is evaluated by the Business mentor for the validation score.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>5. Submission period</CardTitle>
            <CardDescription>When you can submit.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p>The administrator sets opening and closing times (displayed in <strong className="text-foreground">Africa/Algiers</strong> time) and activates the period.</p>
            <p><strong className="text-foreground">Submissions are disabled until the period is both configured and activated.</strong></p>
            <p>Teams may edit links and replace PDFs while the period is open. After closing (server time), submissions are locked automatically.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>6. GitHub deadline rule</CardTitle>
            <CardDescription>Important for repository changes.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p>Commits and pushes <strong className="text-foreground">before</strong> the closing time are allowed. A changed commit SHA between initial submission and the deadline is never a violation.</p>
            <p>The platform records repository state at closing. A violation is only repository activity whose server-provided timestamp is <strong className="text-foreground">after</strong> closing.</p>
            <p>The repository owner must install the Kodikos GitHub App before closing. If it is not installed, or verification is unavailable/unreliable, the result is <strong className="text-foreground">Inconclusive</strong> (not an automatic penalty).</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>7. Scores and ranking</CardTitle>
            <CardDescription>Visibility.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p>Scores and rankings are visible to participants only after the administrator publishes them.</p>
            <p>Total score is out of 100: Business 50 + Validation 5 + Marketing 20 + Technical 25. Ties share a rank.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>8. Not supported</CardTitle>
            <CardDescription>Out of scope / rejected.</CardDescription>
          </CardHeader>
          <CardContent className="text-sm leading-6 text-muted-foreground">
            <ul className="list-disc space-y-1 pl-5">
              <li>Non-PDF uploads, raw video files, archives, or executables.</li>
              <li>Chunked or resumable uploads.</li>
              <li>Per-participant team accounts.</li>
              <li>Submissions after closing, or any client-side bypass of period/size checks.</li>
            </ul>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-3 pb-4">
          <Link href="/login"><Button>Go to team login</Button></Link>
          <Link href="/"><Button variant="outline">Back to home</Button></Link>
        </div>
      </main>
    </div>
  );
}
