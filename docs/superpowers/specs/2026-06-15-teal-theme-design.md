# CmdStation — Teal Theme Design

**Date:** 2026-06-15  
**Status:** Implemented in `src/index.css`

## Summary

Replace the current achromatic (pure grayscale) shadcn/Tailwind theme with a modern teal/cyan color palette, dark as the default appearance. Changes are confined to `src/index.css` only — no component files are modified.

## Design Decisions

| Question | Answer |
|---|---|
| Color palette | Teal / Cyan (hue 185 in oklch) |
| Default mode | Dark |
| Accent intensity | Balanced — teal on primary actions, focus rings, selected highlights, and console keywords; backgrounds stay dark neutral |

## Color Palette

All values use the `oklch` color space. Hue `185` is teal/cyan. Chroma values are kept low for backgrounds (0.01–0.02) and higher for accent/primary (0.14–0.15) to create hierarchy without being garish.

### Dark mode (`.dark` class)

| Token | Value | Role |
|---|---|---|
| `--background` | `oklch(0.115 0.012 185)` | Main app background |
| `--foreground` | `oklch(0.95 0.018 185)` | Primary text |
| `--card` | `oklch(0.175 0.014 185)` | Card / dialog surfaces |
| `--card-foreground` | `oklch(0.95 0.018 185)` | Text on cards |
| `--popover` | `oklch(0.175 0.014 185)` | Popover / dropdown background |
| `--popover-foreground` | `oklch(0.95 0.018 185)` | Text in popovers |
| `--primary` | `oklch(0.62 0.145 185)` | Teal accent — buttons, active elements |
| `--primary-foreground` | `oklch(0.095 0.012 185)` | Dark text on teal buttons |
| `--secondary` | `oklch(0.24 0.018 185)` | Secondary backgrounds |
| `--secondary-foreground` | `oklch(0.95 0.018 185)` | Text on secondary |
| `--muted` | `oklch(0.24 0.014 185)` | Muted backgrounds |
| `--muted-foreground` | `oklch(0.62 0.025 185)` | Muted / placeholder text |
| `--accent` | `oklch(0.26 0.035 185)` | Hover / selection highlight |
| `--accent-foreground` | `oklch(0.88 0.040 185)` | Text on accent |
| `--destructive` | `oklch(0.704 0.191 22.216)` | Error / delete (unchanged) |
| `--border` | `oklch(0.26 0.018 185)` | Borders |
| `--input` | `oklch(0.28 0.020 185)` | Input borders |
| `--ring` | `oklch(0.62 0.145 185)` | Focus ring — teal |
| `--sidebar` | `oklch(0.155 0.014 185)` | Sidebar background (slightly deeper) |
| `--sidebar-foreground` | `oklch(0.95 0.018 185)` | Sidebar text |
| `--sidebar-primary` | `oklch(0.62 0.145 185)` | Sidebar active accent |
| `--sidebar-primary-foreground` | `oklch(0.095 0.012 185)` | Text on sidebar primary |
| `--sidebar-accent` | `oklch(0.24 0.035 185)` | Sidebar hover/selection bg |
| `--sidebar-accent-foreground` | `oklch(0.88 0.040 185)` | Text on sidebar accent |
| `--sidebar-border` | `oklch(0.26 0.018 185)` | Sidebar dividers |
| `--sidebar-ring` | `oklch(0.62 0.145 185)` | Sidebar focus ring |

### Light mode (`:root`)

| Token | Value | Role |
|---|---|---|
| `--background` | `oklch(0.98 0.006 185)` | Very light teal tint |
| `--foreground` | `oklch(0.13 0.015 185)` | Dark teal-tinted text |
| `--card` | `oklch(1 0 0)` | Pure white cards |
| `--card-foreground` | `oklch(0.13 0.015 185)` | |
| `--popover` | `oklch(1 0 0)` | |
| `--popover-foreground` | `oklch(0.13 0.015 185)` | |
| `--primary` | `oklch(0.50 0.14 185)` | Teal (darker for light bg contrast) |
| `--primary-foreground` | `oklch(0.98 0.006 185)` | White text on teal |
| `--secondary` | `oklch(0.94 0.014 185)` | |
| `--secondary-foreground` | `oklch(0.13 0.015 185)` | |
| `--muted` | `oklch(0.94 0.010 185)` | |
| `--muted-foreground` | `oklch(0.52 0.022 185)` | |
| `--accent` | `oklch(0.91 0.025 185)` | Hover/selection — teal tint |
| `--accent-foreground` | `oklch(0.25 0.050 185)` | |
| `--destructive` | `oklch(0.577 0.245 27.325)` | (unchanged) |
| `--border` | `oklch(0.88 0.018 185)` | |
| `--input` | `oklch(0.88 0.018 185)` | |
| `--ring` | `oklch(0.50 0.14 185)` | |
| `--sidebar` | `oklch(0.95 0.012 185)` | |
| `--sidebar-foreground` | `oklch(0.13 0.015 185)` | |
| `--sidebar-primary` | `oklch(0.50 0.14 185)` | |
| `--sidebar-primary-foreground` | `oklch(0.98 0.006 185)` | |
| `--sidebar-accent` | `oklch(0.88 0.025 185)` | |
| `--sidebar-accent-foreground` | `oklch(0.25 0.050 185)` | |
| `--sidebar-border` | `oklch(0.88 0.018 185)` | |
| `--sidebar-ring` | `oklch(0.50 0.14 185)` | |

## What Changes

**File: `src/index.css`**

1. `@theme inline` block: change `--color-background` and `--color-foreground` from hardcoded `hsl()` values to `var(--background)` and `var(--foreground)` respectively — so Tailwind utility classes (`bg-background`, `text-foreground`) correctly track the CSS variable cascade when the `.dark` class is toggled by JS. The existing `body { background: var(--color-background); ... }` rule at line 59 will continue to work correctly via the cascade after this change and does not need to be modified.

2. Remove the `@media (prefers-color-scheme: dark)` block that overrides `--color-background` / `--color-foreground`. This is safe to remove because `App.tsx` already handles dark mode: the `useEffect` on the `theme` setting adds/removes the `.dark` class on `<html>`, including following the system `prefers-color-scheme` media query via `window.matchMedia`. With `@theme inline` now referencing `var(--background)` / `var(--foreground)`, the `.dark` class cascade is sufficient — the `@media` override is redundant and would conflict.

3. Replace all `:root` CSS variable values with light-mode teal palette (table above).

4. Replace all `.dark` CSS variable values with dark-mode teal palette (table above). Note: the current `.dark` values for `--border` and `--input` use alpha syntax (`oklch(1 0 0 / 10%)` and `oklch(1 0 0 / 15%)`). The new values are solid `oklch(0.26 0.018 185)` and `oklch(0.28 0.020 185)` — this is intentional; the alpha trick was used to create a subtle light border over a dark background, and the solid teal-tinted values achieve the same visual result without needing transparency.

## What Does NOT Change

- No component `.tsx` files are modified.
- Hardcoded `neutral-*` Tailwind classes in `CmdListItem.tsx` and `App.tsx` remain. The selected item highlight and divider lines stay neutral gray — acceptable under approach A.
- `src/App.css` is unchanged (Tauri boilerplate, not used by the main UI).
- `src/styles/reset.css` is unchanged.
- Chart color tokens (`--chart-1` through `--chart-5`) are left at their current values — they are not rendered anywhere in the UI.

## Radius

`--radius: 0.625rem` — unchanged.
