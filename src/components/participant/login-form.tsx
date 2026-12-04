"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { KodikosLogo } from "@/components/brand/kodikos-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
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

      <main className="mx-auto flex w-full max-w-md flex-col px-4 py-10 sm:py-16">
        <Card>
          <CardHeader>
            <CardTitle>Team login</CardTitle>
            <CardDescription>
              Enter the shared team code provided by the organizers.
            </CardDescription>
          </CardHeader>
          <form onSubmit={onSubmit}>
            <CardContent className="space-y-4">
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
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode((v) => !v)}
                    className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={showCode ? "Hide team code" : "Show team code"}
                  >
                    {showCode ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  </button>
                </div>
                <FieldHint>Codes are case-sensitive and hyphen-sensitive.</FieldHint>
                {error ? <FieldError>{error}</FieldError> : null}
              </Field>
            </CardContent>
            <CardFooter className="flex-col items-stretch gap-3">
              <Button type="submit" disabled={loading} className="w-full">
                {loading ? "Signing in…" : "Sign in"}
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                Need help? <Link href="/guidelines" className="font-medium text-primary underline-offset-4 hover:underline">Read the submission guidelines</Link>.
              </p>
            </CardFooter>
          </form>
        </Card>
      </main>
    </div>
  );
}
