import * as React from "react";
import { cn } from "@/lib/utils";

function NavBar({ className, ...props }: React.ComponentProps<"header">) {
  return (
    <header
      data-slot="nav-bar"
      className={cn(
        "sticky top-0 z-[var(--z-sticky-nav)] w-full border-b border-border bg-background",
        className,
      )}
      {...props}
    />
  );
}

function NavBarInner({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="nav-bar-inner"
      className={cn("page-container flex h-16 items-center gap-6", className)}
      {...props}
    />
  );
}

function NavBrand({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="nav-brand" className={cn("flex min-w-0 items-center gap-3", className)} {...props} />;
}

function NavLinks({ className, ...props }: React.ComponentProps<"nav">) {
  return (
    <nav
      data-slot="nav-links"
      aria-label="Primary"
      className={cn("flex h-full items-center gap-1", className)}
      {...props}
    />
  );
}

type NavLinkProps = React.ComponentProps<"a"> & { active?: boolean };

function NavLink({ className, active = false, ...props }: NavLinkProps) {
  return (
    <a
      data-slot="nav-link"
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative inline-flex h-16 items-center px-3 text-sm font-medium transition-colors duration-[var(--dur-micro)] outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
        "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-transparent",
        active
          ? "text-foreground after:bg-primary"
          : "text-muted-foreground hover:text-foreground hover:after:bg-border",
        className,
      )}
      {...props}
    />
  );
}

function NavSpacer() {
  return <div className="flex-1" aria-hidden="true" />;
}

export { NavBar, NavBarInner, NavBrand, NavLinks, NavLink, NavSpacer };
