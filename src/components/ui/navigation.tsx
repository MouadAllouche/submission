import * as React from "react";
import { cn } from "@/lib/utils";

function NavBar({ className, ...props }: React.ComponentProps<"header">) {
  return (
    <header
      data-slot="nav-bar"
      className={cn(
        "sticky top-0 z-40 w-full border-b border-border/80 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75",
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
      className={cn("mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-4 sm:px-6", className)}
      {...props}
    />
  );
}

function NavBrand({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="nav-brand" className={cn("flex items-center gap-3", className)} {...props} />;
}

function NavLinks({ className, ...props }: React.ComponentProps<"nav">) {
  return (
    <nav
      data-slot="nav-links"
      aria-label="Primary"
      className={cn("flex items-center gap-1", className)}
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
        "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-secondary text-secondary-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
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
