import * as React from "react";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";

type SelectProps = React.ComponentProps<"select"> & {
  placeholder?: string;
};

function Select({ className, children, placeholder, ...props }: SelectProps) {
  return (
    <div data-slot="select-wrap" className="relative w-full">
      <select
        data-slot="select"
        className={cn(
          "h-10 w-full appearance-none rounded-md border border-input bg-card px-3 py-1 pr-9 text-base text-foreground transition-[color,box-shadow,border-color] duration-[var(--dur-micro)] outline-none sm:text-sm",
          "hover:border-muted-foreground/60 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring",
          "aria-invalid:border-destructive aria-invalid:outline-2 aria-invalid:outline-offset-0 aria-invalid:outline-destructive/30",
          "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55",
          className,
        )}
        {...props}
      >
        {placeholder ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}

function SelectOption(props: React.ComponentProps<"option">) {
  return <option data-slot="select-option" {...props} />;
}

export { Select, SelectOption };
