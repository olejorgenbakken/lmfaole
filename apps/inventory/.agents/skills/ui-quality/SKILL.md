---
name: ui-quality
description: UX, design system, accessibility and React implementation quality. Use for any screen, flow, component or visual change.
---

# UI quality

Consolidates the former ux-design, design-systems, accessibility and
react-quality skills. Visual foundations: `docs/DESIGN-SYSTEM.md`.

## UX

- Identify user, task, frequency, risk, success. Label assumptions; do not
  invent research. Shortest clear flow; remove decisions the system can make
  (see ambient-computing skill).
- Design every state before coding: loading, empty, filtered-empty, error/
  retry, success, disabled, permission denied, destructive confirmation.
- Primary action obvious, secondary quiet. Labels describe outcomes.
  Norwegian Bokmål microcopy, concise and concrete; errors say how to fix.
- Never imply success before the server confirms. Distinguish source data,
  system classification and AI suggestions; show evidence/uncertainty.

## Deslop

- Delete text the user doesn't need to act. No eyebrow labels, all-caps
  kickers, zero-padded numbering, or separator-joined words (`a · b`);
  use layout instead. Show each fact once per page.
- Delete counts, timestamps and KPI tiles the user cannot act on. A badge
  is only for an exception that must be noticed, never plain metadata.
- Fewest borders possible, never nested, never a colored left border.
  Color only for meaning; hierarchy from type size and weight first.
  No gradients, glows, pulsing dots, sparkle or emoji icons.
- One filled primary button per view. Full row clickable where a row
  leads somewhere, with a cue visible before hover. Never nest modals.
- No layout shift: reserve space for loading, hover and selected states.
  One skeleton matching the final layout; never chain skeletons or flash
  an empty state while loading.
- Tabs, search and filters live in the URL so views are shareable and
  survive refresh. Summary first; cap long lists with "Vis flere".
- Monospace only for literal machine text (code, IDs). Show a brand's
  logo instead of its name where a logo is available.
- Critique the finished screen, then delete more before shipping.

## Subtraction audit (before any UI change)

1. Screenshot every page/state (empty, loading, error, populated) —
   `tests/ui-audit.spec.ts` captures them with an element inventory and
   budgets; run it before and after.
2. Inventory cards, badges, icons, shadows, borders, animations. Each
   element needs a one-sentence job; no job means removal.
3. Reference real shipped products for density/type/spacing, not a
   generic SaaS look. Fixed reference set: Linear (list/detail density,
   15px type), Vercel/Geist (dashboard restraint, this app's language),
   Mobbin screens for the exact pattern being built (dashboard, list,
   dialog, empty state). Name the reference pattern used in the PR.
4. Remove first: unneeded card containment, restating badges/pills,
   decorative icons/shadows/gradients, narrating helper copy, purposeless
   motion. Rebuild hierarchy with type, spacing, alignment.
5. Never change functionality, routes, data or copy meaning in a
   subtraction pass. Work one screen at a time, explain each removal.
6. Deterministic enforcement: `npm run check:ui` rejects shadows
   (dialog excepted), pills outside badge/avatar, decorative animation,
   Badge use in screens, and nested cards. Budgets in the audit spec
   fail CI when a screen grows clutter back.

## Typography

- Hierarchy from spacing and proximity first, then size/weight/color;
  do not pull every lever at once. More space above a heading than below
  it, less space within a group than between groups.
- Type scale tokens only (`text-xs/sm/base/lg/2xl/title` in
  `src/styles.css`); body 15px/1.5, tracking -0.011em, title 28px/1.15
  at -0.02em. Arbitrary font sizes are rejected by `npm run check:ui`.
- Reading measure 45–65ch for prose; headings `text-wrap: balance`,
  paragraphs `text-wrap: pretty` (set in base CSS, do not override).
- Left-aligned text only; never justified. No `leading-none`.
- Numbers that align or change use `tabular-nums`, not monospace.

## Design system

- shadcn/ui components owned in `src/components/ui/` on Base UI primitives,
  Tailwind v4, Geist tokens in `src/styles.css`. Add tokens, never hard-code
  colors. One design language — no competing systems or variant explosion.
- Compact hierarchy, restrained typography, stable layouts, mobile-first
  from 320px, dark mode via `prefers-color-scheme`, reduced motion respected.

## Accessibility (WCAG 2.2 AA target)

- Semantic HTML; buttons for actions, links for navigation. Every input
  labelled; icon-only controls have accessible names.
- Full keyboard operation, logical focus order, always-visible focus.
  Dialogs trap and return focus (Base UI primitive — do not reimplement).
- Status/errors announced via live regions without chatter; never
  color-only state; sufficient contrast; 44px touch targets; reflow at
  320px and 200% zoom.
- Axe (WCAG 2A/AA) runs in Playwright — keep it green, and manually check
  keyboard path for new interactions.

## React implementation

- Minimal state; derive, don't duplicate. Model async explicitly
  (loading/refresh/pending/success/failure); guard duplicate mutations;
  debounce remote search; ignore stale responses.
- Thin frontend: RPC parameters for intent, render server-shaped data
  (supabase-first skill). Typed API boundaries, exhaustive unions, stable
  keys, defensive handling of null/malformed API values.
- Base UI, not Radix: compose with the `render` prop, not `asChild`. Read the
  existing primitive in `src/components/ui/` before using or adding one.
- Do not grow `src/App.tsx` with new screens; put a new screen in its own
  module and keep Supabase calls in `src/lib/`.
- No effects for derived state, no speculative memoization, no new
  dependency without concrete value. Extract components by responsibility,
  not by line count.
