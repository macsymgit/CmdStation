# Teal Theme Implementation Plan

> **Status:** Implemented in `src/index.css`. This is a record of finished work, not a task to run. The current palette is in that file.

**Goal:** Replace the achromatic (pure grayscale) CSS variable palette in `src/index.css` with a modern teal/cyan theme (oklch hue 185), dark mode as default appearance.

**Architecture:** Single-file change to `src/index.css`. Fix the `@theme inline` block so Tailwind utilities follow the CSS variable cascade, remove the now-redundant `@media` dark mode override, and replace all oklch color values in `:root` (light) and `.dark` (dark) with teal-chroma equivalents. No component files are touched.

**Tech Stack:** Tailwind CSS v4, shadcn/ui, oklch color space, Tauri desktop app.

**Spec:** `docs/superpowers/specs/2026-06-15-teal-theme-design.md`

---

## Chunk 1: Update `src/index.css`

**Files:**
- Modify: `src/index.css`

No unit tests apply — this is a purely visual CSS change. Verification is done by running the app and inspecting the UI.

---

### Task 1: Fix `@theme inline` — wire color tokens to CSS variables

**Files:**
- Modify: `src/index.css` (lines 8–49, the `@theme inline` block)

Currently `--color-background` and `--color-foreground` are hardcoded `hsl()` values. This means the Tailwind `bg-background` / `text-foreground` utilities ignore the `.dark` class toggle and only respond to the system `@media` query. Changing them to `var()` references fixes this.

- [ ] **Step 1: Edit the `@theme inline` block**

In `src/index.css`, find:
```css
@theme inline {
  --color-background: hsl(0 0% 100%);
  --color-foreground: hsl(0 0% 3.9%);
```
Replace those two lines with:
```css
@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
```
Leave all other lines in the `@theme inline` block untouched.

- [ ] **Step 2: Remove the `@media (prefers-color-scheme: dark)` block**

Find and delete this entire block (currently around lines 51–56):
```css
@media (prefers-color-scheme: dark) {
  :root {
    --color-background: hsl(0 0% 3.9%);
    --color-foreground: hsl(0 0% 98%);
  }
}
```
This is safe to remove because `App.tsx` already calls `window.matchMedia("(prefers-color-scheme: dark)")` and adds/removes the `.dark` class on `<html>` accordingly. With `@theme inline` now using `var()`, the `.dark` cascade is sufficient.

- [ ] **Step 3: Commit**

```bash
git add src/index.css
git commit -m "fix: wire @theme inline color tokens to CSS variables"
```

---

### Task 2: Replace `:root` light-mode palette

**Files:**
- Modify: `src/index.css` (the `:root { ... }` block)

Replace the entire `:root` block (keep `--radius` and all `--chart-*` values as-is, only replace the values shown):

- [ ] **Step 1: Update `:root` values**

Find the `:root {` block and replace every token listed below. Do not change `--radius`, `--chart-1` through `--chart-5`.

```css
:root {
  --background: oklch(0.98 0.006 185);
  --foreground: oklch(0.13 0.015 185);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.13 0.015 185);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.13 0.015 185);
  --primary: oklch(0.50 0.14 185);
  --primary-foreground: oklch(0.98 0.006 185);
  --secondary: oklch(0.94 0.014 185);
  --secondary-foreground: oklch(0.13 0.015 185);
  --muted: oklch(0.94 0.010 185);
  --muted-foreground: oklch(0.52 0.022 185);
  --accent: oklch(0.91 0.025 185);
  --accent-foreground: oklch(0.25 0.050 185);
  --destructive: oklch(0.577 0.245 27.325);
  --border: oklch(0.88 0.018 185);
  --input: oklch(0.88 0.018 185);
  --ring: oklch(0.50 0.14 185);
  --chart-1: oklch(0.87 0 0);
  --chart-2: oklch(0.556 0 0);
  --chart-3: oklch(0.439 0 0);
  --chart-4: oklch(0.371 0 0);
  --chart-5: oklch(0.269 0 0);
  --radius: 0.625rem;
  --sidebar: oklch(0.95 0.012 185);
  --sidebar-foreground: oklch(0.13 0.015 185);
  --sidebar-primary: oklch(0.50 0.14 185);
  --sidebar-primary-foreground: oklch(0.98 0.006 185);
  --sidebar-accent: oklch(0.88 0.025 185);
  --sidebar-accent-foreground: oklch(0.25 0.050 185);
  --sidebar-border: oklch(0.88 0.018 185);
  --sidebar-ring: oklch(0.50 0.14 185);
}
```

- [ ] **Step 2: Commit**

```bash
git add src/index.css
git commit -m "theme: apply teal palette to light mode CSS variables"
```

---

### Task 3: Replace `.dark` dark-mode palette

**Files:**
- Modify: `src/index.css` (the `.dark { ... }` block)

The current `.dark` block uses achromatic grays and alpha-blended borders. Replace with solid teal-tinted values. Do not change `--chart-*` tokens.

- [ ] **Step 1: Update `.dark` values**

Find the `.dark {` block and replace it in full:

```css
.dark {
  --background: oklch(0.115 0.012 185);
  --foreground: oklch(0.95 0.018 185);
  --card: oklch(0.175 0.014 185);
  --card-foreground: oklch(0.95 0.018 185);
  --popover: oklch(0.175 0.014 185);
  --popover-foreground: oklch(0.95 0.018 185);
  --primary: oklch(0.62 0.145 185);
  --primary-foreground: oklch(0.095 0.012 185);
  --secondary: oklch(0.24 0.018 185);
  --secondary-foreground: oklch(0.95 0.018 185);
  --muted: oklch(0.24 0.014 185);
  --muted-foreground: oklch(0.62 0.025 185);
  --accent: oklch(0.26 0.035 185);
  --accent-foreground: oklch(0.88 0.040 185);
  --destructive: oklch(0.704 0.191 22.216);
  --border: oklch(0.26 0.018 185);
  --input: oklch(0.28 0.020 185);
  --ring: oklch(0.62 0.145 185);
  --chart-1: oklch(0.87 0 0);
  --chart-2: oklch(0.556 0 0);
  --chart-3: oklch(0.439 0 0);
  --chart-4: oklch(0.371 0 0);
  --chart-5: oklch(0.269 0 0);
  --sidebar: oklch(0.155 0.014 185);
  --sidebar-foreground: oklch(0.95 0.018 185);
  --sidebar-primary: oklch(0.62 0.145 185);
  --sidebar-primary-foreground: oklch(0.095 0.012 185);
  --sidebar-accent: oklch(0.24 0.035 185);
  --sidebar-accent-foreground: oklch(0.88 0.040 185);
  --sidebar-border: oklch(0.26 0.018 185);
  --sidebar-ring: oklch(0.62 0.145 185);
}
```

Note: the original `--border` and `--input` used alpha values (`oklch(1 0 0 / 10%)`, `oklch(1 0 0 / 15%)`). The new solid values are intentional — they achieve the same subtle border effect without transparency.

- [ ] **Step 2: Commit**

```bash
git add src/index.css
git commit -m "theme: apply teal palette to dark mode CSS variables"
```

---

### Task 4: Visual verification

- [ ] **Step 1: Run the dev server**

```bash
npm run tauri dev
```

Wait for the app window to open.

- [ ] **Step 2: Verify dark mode appearance**

Check the following in the app window (dark mode should be active by default if your system is set to dark):
- Background has a very dark teal tint (not pure black)
- Header and sidebar have a slightly different dark teal tone from the main area
- Buttons and icon buttons show a teal glow/ring on focus
- The selected command in the sidebar has a teal-tinted highlight background
- Console output area is the darkest surface
- Destructive (delete) buttons still appear red

- [ ] **Step 3: Verify light mode appearance**

Open Settings → switch theme to Light. Check:
- Background has a barely-there teal tint (near white)
- Primary buttons are teal
- Borders have a soft teal tone

- [ ] **Step 4: Verify system preference toggle**

Switch theme back to System. Toggle your OS dark/light mode. The app should follow automatically without a restart.

- [ ] **Step 5: Final commit (if any visual fixes were needed)**

```bash
git add src/index.css
git commit -m "theme: visual fix <description>"
```

If no fixes were needed, skip this step.
