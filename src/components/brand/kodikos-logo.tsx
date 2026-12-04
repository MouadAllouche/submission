import { cn } from "@/lib/utils";

type KodikosLogoProps = {
  /** "purple" = plum/purple mark for light backgrounds. "white" = white mark for dark/plum backgrounds. */
  variant?: "purple" | "white";
  /** Show the "Kodikos" wordmark next to the mark. */
  showWordmark?: boolean;
  className?: string;
  /** Accessible label. Defaults to "Kodikos". */
  label?: string;
};

/**
 * Replaceable Kodikos brand mark.
 *
 * Temporary asset: a coding-inspired mark (angle brackets + slash) with the
 * Kodikos wordmark. Replace this component's internals (or swap in official
 * SVGs from /public/brand) when official logo assets are supplied.
 *
 * Official asset slots (reserved):
 * - /public/brand/kodikos-logo-purple.svg
 * - /public/brand/kodikos-logo-white.svg
 */
export function KodikosLogo({
  variant = "purple",
  showWordmark = true,
  className,
  label = "Kodikos",
}: KodikosLogoProps) {
  const mark = variant === "white" ? "#FFFFFF" : "#35174C";
  const accent = variant === "white" ? "#F5ECFB" : "#9741DA";
  const word = variant === "white" ? "#FFFFFF" : "#35174C";

  return (
    <span
      role="img"
      aria-label={label}
      className={cn("inline-flex items-center gap-2.5 select-none", className)}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 32 32"
        className="size-8 shrink-0"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect width="32" height="32" rx="9" fill={mark} fillOpacity={variant === "white" ? 0.18 : 1} />
        <path
          d="M11.2 10.5 7 16l4.2 5.5M20.8 10.5 25 16l-4.2 5.5M17.8 9.5 14.2 22.5"
          stroke={variant === "white" ? "#FFFFFF" : "#F5ECFB"}
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="16" r="1.1" fill={accent} />
      </svg>
      {showWordmark ? (
        <span
          aria-hidden="true"
          className="text-lg font-semibold tracking-tight leading-none"
          style={{ color: word }}
        >
          kodikos
        </span>
      ) : null}
    </span>
  );
}
