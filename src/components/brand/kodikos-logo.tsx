import Image from "next/image";
import { cn } from "@/lib/utils";

type KodikosLogoProps = {
  /** "purple" = plum wordmark for light backgrounds. "white" = white wordmark for dark/plum backgrounds. */
  variant?: "purple" | "white";
  /** Show the "Kodikos" wordmark next to the mark. */
  showWordmark?: boolean;
  className?: string;
  /** Accessible label. Defaults to "Kodikos". */
  label?: string;
};

/**
 * Kodikos brand mark.
 *
 * Renders the official logo asset (`/brand/kodikos-logo.png`) with the
 * "kodikos" wordmark. The mark carries its own plum-on-white tile, so it reads
 * on both light paper and dark/plum surfaces. The `variant` prop controls the
 * wordmark colour only, keeping the original component interface.
 */
export function KodikosLogo({
  variant = "purple",
  showWordmark = true,
  className,
  label = "Kodikos",
}: KodikosLogoProps) {
  const wordColor = variant === "white" ? "var(--brand-white)" : "var(--brand-plum)";

  return (
    <span
      role="img"
      aria-label={label}
      className={cn("inline-flex items-center gap-2.5 select-none", className)}
    >
      <Image
        src="/brand/kodikos-logo.png"
        alt=""
        aria-hidden="true"
        width={345}
        height={345}
        loading="eager"
        className="size-8 shrink-0"
      />
      {showWordmark ? (
        <span
          aria-hidden="true"
          className="text-[1.15rem] font-semibold leading-none tracking-[-0.02em]"
          style={{ color: wordColor }}
        >
          kodikos
        </span>
      ) : null}
    </span>
  );
}
