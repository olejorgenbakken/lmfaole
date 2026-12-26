---
name: lmfaole-taste
description: Use when anything a person reads or looks at is designed, built or reviewed here - the core values for taste and against AI slop, distilled 2026-12-26 from ten public design skills, applied inside this repository's design system rather than instead of it.
---

# Taste: the core values

Distilled from public design skills (ui-ux-pro-max-skill, taste-skill, archify, diagram-design, hallmark,
ai-website-cloner-template, frontend-slides, jakubkrehel/skills, scroll-world, stitch-skills), read 2026-12-26.
Their principles are adopted below in this repository's own words; their code, themes, templates and tools are not
imported. Where they conflict with the design system, the design system wins: it is the taste already decided.

## 1. Built from the job

A page exists for what the reader came to do: book, read, decide, continue. The action sits where the category puts
it, the page ends on it, and everything that does not serve the job is removed before anything is added. Subtraction
first: cards, badges, gradients, icons, helper copy and whitespace each have to earn their place, and the hierarchy
is rebuilt with type and spacing, not decoration. (hallmark, taste-skill)

## 2. The floor never ships; reflexes need a reason

Three tiers, checked in **lmfaole-review**:

- **Floor** — never ships: contrast or focus failures, motion that ignores `prefers-reduced-motion`, a broken phone
  layout, invented facts, a form that says thanks without sending anything, a link or button that does nothing.
- **Reflex** — the defaults a model falls into, overruled only with a reason on the record: an eyebrow above every
  heading, tracked-capital labels, one coloured word in a headline, purple gradients, glassmorphism, a hero that
  misses its screen, an email sign-up at the end of every page, three identical feature cards, emoji as icons.
- **Finish** — craft detail that never blocks a ship: optical alignment, radius and shadow exactness, icon states,
  punctuation, wrapping. (hallmark, jakubkrehel/skills)

`scripts/taste.test.ts` holds the machine-checkable reflexes; the rest is the reviewer's eye.

## 3. Reference before invention

Before designing, name the reference: a real product, a page in this repository, or a design-system pattern that
already solves it. Study it at matched sizes and states (desktop and phone, light and dark, empty and full), then
build inside the design system — never clone another site's design, assets or copy, and never import a theme pack:
one material, ours. When taste is the open question, show visual options and let the owner pick, instead of asking
him to describe an aesthetic in words. (ai-website-cloner-template's observe/compare loop, frontend-slides'
show-don't-tell, taste-skill, stitch-skills' design-system-first)

## 4. One system, exact values

Colour, type, spacing, radius, shadow and motion come from tokens and components, with exact values decided once in
`packages/designsystem` — not approximated per page. A palette is a system of named semantic tokens measured for
contrast, not a set of hex values that look fine together. Typography is a scale with wrapping, truncation and
punctuation rules, not font sizes chosen per heading. Motion decides first whether anything should animate at all;
what does, uses the system's duration, easing, scale and distance, and stops under reduced motion. (jakubkrehel/skills,
ui-ux-pro-max-skill, stitch-skills)

## 5. Diagrams and presentations are editorial

A diagram is drawn in the brand, as one self-contained file, with no shadows and no default-tool look: pick the type
that matches the argument, state the plan before drawing, label everything a reader needs, and validate that the
diagram still matches the code or data it describes. A presentation is the same discipline at 16:9: one idea per
slide, distinctive but inside the brand, accessible, and checked slide by slide — never a wall of generated bullets.
(archify, diagram-design, frontend-slides)

## 6. Verify in a real browser, then a fresh eye

Nothing visual is done from the code alone: render it, screenshot the width classes in light and dark, exercise the
states (loading, empty, error, done), and compare against the reference from section 3. Then review it as a stranger
would — the ranked findings of **designsystem-review** and **lmfaole-review**, not «looks good». (taste-skill,
hallmark, jakubkrehel/skills)

## Deliberately not adopted

- **Cloning websites** (ai-website-cloner-template): references are studied, never recreated.
- **Theme/template packs and generated style presets** (hallmark, frontend-slides, ui-ux-pro-max-skill): the design
  system is the one material; a new look is a design-system change, not a page theme.
- **Scroll-scrubbed 3D landings** (scroll-world): motion here is restrained, content is complete at rest, and no page
  needs a camera flight or paid video generation.
- **External design tools as a dependency** (stitch-skills' MCP, archify/diagram-design generators): diagrams and
  pages are built from the repository's own components and files, so they stay editable and checked.
