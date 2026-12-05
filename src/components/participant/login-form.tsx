"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldHint, Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer } from "@/components/ui/navigation";

export function LoginForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!code.trim()) {
      setError("Enter your team code.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/team-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ code }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Login failed. Please try again.");
        return;
      }
      router.push("/team");
      router.refresh();
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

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
            <NavLink href="/guidelines">Guidelines</NavLink>
            <NavLink href="/login" active>Team login</NavLink>
          </NavLinks>
          <NavSpacer />
          <ThemeToggle />
        </NavBarInner>
      </NavBar>

      <main className="page-container flex min-h-[calc(100vh-4rem)] w-full items-center py-12">
        <div className="mx-auto grid w-full max-w-4xl overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[0.85fr_1.15fr]">
          <div className="hidden flex-col justify-between gap-10 bg-primary p-8 text-primary-foreground lg:flex">
            <KodikosLogo variant="white" />
            <p className="text-xs font-medium text-primary-foreground/70">Submission Platform</p>
          </div>

          <div className="p-6 sm:p-10">
            <div className="mb-8 space-y-2">
              <h1 className="font-display text-[2.2rem] leading-[1.05] tracking-[-0.03em] text-foreground">Team login</h1>
              <p className="max-w-sm text-sm leading-6 text-muted-foreground">
                Enter the shared team code provided by the organizers.
              </p>
            </div>

            <form onSubmit={onSubmit} className="space-y-5">
              <Field>
                <Label htmlFor="team-code">Team code</Label>
                <div className="relative">
                  <Input
                    id="team-code"
                    name="code"
                    type={showCode ? "text" : "password"}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    autoCapitalize="characters"
                    placeholder="Enter your team code"
                    aria-invalid={error ? true : undefined}
                    className="pr-10 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode((v) => !v)}
                    className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors duration-[var(--dur-micro)] hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    aria-label={showCode ? "Hide team code" : "Show team code"}
                  >
                    {showCode ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  </button>
                </div>
                <FieldHint>Codes are case-sensitive and hyphen-sensitive.</FieldHint>
                {error ? <FieldError>{error}</FieldError> : null}
              </Field>

              <div className="space-y-3">
                <Button type="submit" disabled={loading} className="w-full">
                  {loading ? "Signing in…" : "Sign in"}
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                  Need help? <Link href="/guidelines" className="font-medium text-primary underline-offset-4 hover:underline">Read the submission guidelines</Link>.
                </p>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
