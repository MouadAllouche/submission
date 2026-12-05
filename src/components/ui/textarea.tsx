import * as React from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-base text-foreground transition-[color,box-shadow,border-color] duration-[var(--dur-micro)] outline-none selection:bg-primary/20 placeholder:text-muted-foreground sm:text-sm",
        "hover:border-muted-foreground/60 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring",
        "aria-invalid:border-destructive aria-invalid:outline-2 aria-invalid:outline-offset-0 aria-invalid:outline-destructive/30",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55",
        "resize-y",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
