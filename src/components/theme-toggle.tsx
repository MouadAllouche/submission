"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme, type ThemePreference } from "@/components/theme-provider";

const order: ThemePreference[] = ["system", "light", "dark"];

const labels: Record<ThemePreference, string> = {
  system: "System theme",
  light: "Light theme",
  dark: "Dark theme",
};

const emptySubscribe = () => () => {};

export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  function cycle() {
    const idx = order.indexOf(preference);
    const next = order[(idx + 1) % order.length] ?? "system";
    setPreference(next);
  }

  // Render a stable icon before mount to avoid hydration mismatch.
  const active = mounted ? preference : "system";
  const Icon = active === "dark" ? Moon : active === "light" ? Sun : Monitor;
  const label = labels[active];

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={cycle}
      aria-label={`Theme: ${label}. Click to switch.`}
      title={`Theme: ${label}`}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}
