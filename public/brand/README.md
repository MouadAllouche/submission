# Kodikos brand assets (placeholders)

These files reserve the official logo replacement slots for Milestone 4 / D-29.

Replace with official assets when supplied:
- `kodikos-logo-purple.svg` — for light backgrounds (purple/plum mark)
- `kodikos-logo-white.svg` — for dark/plum backgrounds (white mark)

The in-app component `src/components/brand/kodikos-logo.tsx` is the canonical
replaceable logo component. It currently renders a temporary coding-inspired
mark + "kodikos" wordmark and supports `variant="purple" | "white"`.
When official SVGs are available, update that component to use them (or render
the SVGs directly) while keeping the same prop interface.
