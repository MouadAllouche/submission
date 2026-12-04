"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "default" | "success" | "error";

export type ToastInput = {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
};

type ToastRecord = ToastInput & { id: string };

type ToastContextValue = {
  notify: (toast: ToastInput) => void;
};

const ToastContext = React.createContext<ToastContextValue | null>(null);

function variantClasses(variant: ToastVariant = "default") {
  switch (variant) {
    case "success":
      return "border-emerald-600/20 bg-card text-foreground";
    case "error":
      return "border-destructive/25 bg-card text-foreground";
    default:
      return "border-border bg-card text-foreground";
  }
}

function accentClasses(variant: ToastVariant = "default") {
  switch (variant) {
    case "success":
      return "bg-emerald-600";
    case "error":
      return "bg-destructive";
    default:
      return "bg-primary";
  }
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastRecord[]>([]);

  const notify = React.useCallback((toast: ToastInput) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const record: ToastRecord = { variant: "default", durationMs: 4000, ...toast, id };
    setToasts((prev) => [...prev, record]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, record.durationMs);
  }, []);

  const dismiss = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        data-slot="toast-viewport"
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(100%-2rem,24rem)] flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            data-slot="toast"
            role="status"
            className={cn(
              "pointer-events-auto relative overflow-hidden rounded-xl border p-4 pr-10 shadow-lg",
              variantClasses(toast.variant),
            )}
          >
            <span
              aria-hidden="true"
              className={cn("absolute top-0 left-0 h-full w-1", accentClasses(toast.variant))}
            />
            <p className="text-sm font-medium text-foreground">{toast.title}</p>
            {toast.description ? (
              <p className="mt-1 text-sm text-muted-foreground">{toast.description}</p>
            ) : null}
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="absolute top-3 right-3 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Dismiss notification"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
