# Kodikos brand assets

The official brand mark lives at `kodikos-logo.png` (purple glyph on a
plum-on-white tile). It is served as `/brand/kodikos-logo.png`.

- `kodikos-logo.png` — official mark, used by the in-app component and the
  browser icon (`src/app/icon.png`).
- `kodikos-logo-purple.svg` / `kodikos-logo-white.svg` — reserved placeholder
  variants kept for future use.

The in-app component `src/components/brand/kodikos-logo.tsx` is the canonical
logo component. It renders the PNG mark plus the "kodikos" wordmark and keeps
the original `variant="purple" | "white"` prop interface (the variant now
controls the wordmark colour).
