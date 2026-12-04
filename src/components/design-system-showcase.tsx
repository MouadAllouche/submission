"use client";

import { useState } from "react";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { Field, FieldError, FieldHint, Label } from "@/components/ui/label";
import { NavBar, NavBarInner, NavBrand, NavLink, NavLinks, NavSpacer } from "@/components/ui/navigation";
import { Select, SelectOption } from "@/components/ui/select";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";

const sampleRows = [
  { name: "Atlas", status: "Ready", track: "Tech", note: "All deliverables present" },
  { name: "Nova", status: "Pending", track: "Business", note: "Missing evidence PDF" },
  { name: "Orbit", status: "Review", track: "Marketing", note: "Awaiting mentor score" },
];

export function DesignSystemShowcase() {
  const { notify } = useToast();
  const [email, setEmail] = useState("");
  const [track, setTrack] = useState("");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <NavBar>
        <NavBarInner>
          <NavBrand>
            <KodikosLogo />
            <span className="hidden text-sm text-muted-foreground sm:inline">Submission Platform</span>
          </NavBrand>
          <NavLinks className="hidden md:flex">
            <NavLink href="#" active>Design system</NavLink>
            <NavLink href="#components">Components</NavLink>
            <NavLink href="#states">States</NavLink>
          </NavLinks>
          <NavSpacer />
          <div className="flex items-center gap-2">
            <Badge variant="secondary">Milestone 4</Badge>
            <ThemeToggle />
          </div>
        </NavBarInner>
      </NavBar>

      <main id="components" className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
        <section className="grid gap-6 rounded-2xl border border-border bg-card p-6 sm:p-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-4">
            <p className="text-sm font-medium tracking-wide text-primary uppercase">Kodikos platform foundation</p>
            <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Kodikos Submission Platform
            </h1>
            <p className="max-w-2xl text-base leading-7 text-muted-foreground">
              A clear, modern workspace for competition teams and mentors. This shared design system defines the
              brand tokens, typography, themes, and reusable interface components used across the platform.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button>Primary action</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
            </div>
          </div>

          <div className="grid gap-4">
            <div className="rounded-xl border border-border bg-background p-5">
              <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Logo variations</p>
              <div className="flex flex-col gap-3">
                <div className="rounded-lg border border-border bg-white p-4">
                  <KodikosLogo variant="purple" />
                </div>
                <div className="rounded-lg p-4" style={{ backgroundColor: "#35174C" }}>
                  <KodikosLogo variant="white" />
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-background p-5">
              <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Brand colors</p>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { name: "Deep plum", hex: "#35174C" },
                  { name: "Purple", hex: "#9741DA" },
                  { name: "Light purple", hex: "#F5ECFB" },
                  { name: "White", hex: "#FFFFFF" },
                ].map((c) => (
                  <div key={c.hex} className="space-y-1.5">
                    <div className="h-12 rounded-md border border-border" style={{ backgroundColor: c.hex }} aria-label={`${c.name} swatch`} />
                    <p className="text-[11px] leading-4 text-muted-foreground">
                      <span className="block font-medium text-foreground">{c.name}</span>
                      {c.hex}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Form controls</CardTitle>
              <CardDescription>Labels, inputs, select, textarea, and validation messages.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Field>
                <Label htmlFor="demo-email">Email address</Label>
                <Input
                  id="demo-email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <FieldHint>Use a reachable email address.</FieldHint>
              </Field>

              <Field>
                <Label htmlFor="demo-track">Track</Label>
                <Select id="demo-track" value={track} onChange={(e) => setTrack(e.target.value)} aria-label="Track">
                  <SelectOption value="">Select a track</SelectOption>
                  <SelectOption value="tech">Technology</SelectOption>
                  <SelectOption value="business">Business</SelectOption>
                  <SelectOption value="marketing">Marketing</SelectOption>
                </Select>
              </Field>

              <Field>
                <Label htmlFor="demo-notes">Notes</Label>
                <Textarea id="demo-notes" placeholder="Short description…" rows={3} />
              </Field>

              <Field>
                <Label htmlFor="demo-invalid">Project name</Label>
                <Input id="demo-invalid" aria-invalid="true" defaultValue="" placeholder="Required field" />
                <FieldError>This field is required.</FieldError>
              </Field>
            </CardContent>
            <CardFooter>
              <Button size="sm">Save</Button>
              <Button size="sm" variant="outline">Cancel</Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Buttons, badges, and dialog</CardTitle>
              <CardDescription>Reusable variants and interactive feedback.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <Badge>Default</Badge>
                <Badge variant="secondary">Secondary</Badge>
                <Badge variant="outline">Outline</Badge>
                <Badge variant="success">Success</Badge>
                <Badge variant="warning">Warning</Badge>
                <Badge variant="danger">Error</Badge>
                <Badge variant="muted">Muted</Badge>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button size="sm">Small</Button>
                <Button size="default">Default</Button>
                <Button size="lg">Large</Button>
                <Button variant="destructive">Destructive</Button>
                <Button disabled>Disabled</Button>
              </div>

              <div className="flex flex-wrap gap-3">
                <Dialog>
                  <DialogTrigger render={<Button variant="outline" />}>Open dialog</DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Confirm action</DialogTitle>
                      <DialogDescription>
                        Dialogs are used for focused decisions without leaving the current page.
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
                      <DialogClose render={<Button />}>Confirm</DialogClose>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                <Button
                  variant="secondary"
                  onClick={() =>
                    notify({
                      title: "Saved",
                      description: "Your changes were recorded successfully.",
                      variant: "success",
                    })
                  }
                >
                  Show toast
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Card>
            <CardHeader>
              <CardTitle>Table</CardTitle>
              <CardDescription>Readable tabular layout for structured data.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableCaption>Sample table for design-system verification.</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Team</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Track</TableHead>
                    <TableHead>Note</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sampleRows.map((row) => (
                    <TableRow key={row.name}>
                      <TableCell className="font-medium text-foreground">{row.name}</TableCell>
                      <TableCell>
                        <Badge
                          variant={row.status === "Ready" ? "success" : row.status === "Pending" ? "warning" : "secondary"}
                        >
                          {row.status}
                        </Badge>
                      </TableCell>
                      <TableCell>{row.track}</TableCell>
                      <TableCell className="text-muted-foreground">{row.note}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div id="states" className="grid gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Interface states</CardTitle>
                <CardDescription>Loading, empty, and error feedback.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <LoadingState label="Loading content…" />
                <EmptyState
                  title="No items yet"
                  description="When there is no data, show a clear next step."
                  action={<Button size="sm" variant="outline">Create item</Button>}
                />
                <ErrorState
                  title="Could not load data"
                  message="Check the connection and try again."
                  action={<Button size="sm" variant="outline">Retry</Button>}
                />
              </CardContent>
            </Card>
          </div>
        </section>

        <footer className="border-t border-border pt-6 pb-2 text-sm text-muted-foreground">
          <p>Kodikos Submission Platform — shared UI foundation. Authentication and product workflows remain unchanged.</p>
        </footer>
      </main>
    </div>
  );
}
