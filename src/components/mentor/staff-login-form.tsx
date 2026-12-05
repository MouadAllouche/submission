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

function destinationForRole(role: string | null | undefined): string {
  switch (role) {
    case "admin": return "/admin/teams";
    case "business": return "/mentor/business";
    case "marketing": return "/mentor/marketing";
    case "technical": return "/mentor/technical";
    default: return "/mentor/login";
  }
}

export function StaffLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/staff-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Login failed. Please try again.");
        return;
      }
      const meRes = await fetch("/api/me", { credentials: "same-origin", cache: "no-store" });
      const me = (await meRes.json().catch(() => null)) as { authenticated?: boolean; subjectType?: string; role?: string | null } | null;
      if (!me?.authenticated || me.subjectType !== "staff") {
        setError("Login failed. Please try again.");
        return;
      }
      router.push(destinationForRole(me.role));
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
            <span className="hidden text-sm text-muted-foreground sm:inline">Mentor / staff access</span>
          </NavBrand>
          <NavLinks className="hidden md:flex">
            <NavLink href="/">Home</NavLink>
            <NavLink href="/guidelines">Guidelines</NavLink>
            <NavLink href="/mentor/login" active>Staff login</NavLink>
          </NavLinks>
          <NavSpacer />
          <ThemeToggle />
        </NavBarInner>
      </NavBar>

      <main className="page-container flex min-h-[calc(100vh-4rem)] w-full items-center py-12">
        <div className="mx-auto grid w-full max-w-4xl overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[0.85fr_1.15fr]">
          <div className="hidden flex-col justify-between gap-10 bg-primary p-8 text-primary-foreground lg:flex">
            <KodikosLogo variant="white" />
            <p className="text-xs font-medium text-primary-foreground/70">Mentor / staff access</p>
          </div>

          <div className="p-6 sm:p-10">
            <div className="mb-8 space-y-2">
              <h1 className="font-display text-[2.2rem] leading-[1.05] tracking-[-0.03em] text-foreground">Staff login</h1>
              <p className="max-w-sm text-sm leading-6 text-muted-foreground">Sign in with your staff account. Mentors are redirected to their assigned portal.</p>
            </div>

            <form onSubmit={onSubmit} className="space-y-5">
              <Field>
                <Label htmlFor="staff-email">Email</Label>
                <Input id="staff-email" name="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field>
                <Label htmlFor="staff-password">Password</Label>
                <div className="relative">
                  <Input id="staff-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" aria-invalid={error ? true : undefined} />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors duration-[var(--dur-micro)] hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" aria-label={showPassword ? "Hide password" : "Show password"}>
                    {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  </button>
                </div>
                <FieldHint>Use the account provided by the administrators.</FieldHint>
                {error ? <FieldError>{error}</FieldError> : null}
              </Field>

              <div className="space-y-3">
                <Button type="submit" disabled={loading} className="w-full">{loading ? "Signing in…" : "Sign in"}</Button>
                <p className="text-center text-sm text-muted-foreground">Team participant? <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">Use team code login</Link>.</p>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
