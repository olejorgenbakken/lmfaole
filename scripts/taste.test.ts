/**
 * The machine-checkable half of `.claude/skills/lmfaole-taste/`: the reflexes a model falls into that a test can
 * catch. Apps are built from the design system, so slop tells in an app's own source are a page inventing its own
 * look: gradients, glass, tracked-capital eyebrows, emoji as icons, viewport-unit type. The design system itself
 * is exempt - it is where exact values live, and its own tests hold it. Inventory is exempt for now: it arrived
 * with its own UI and migrates to the design system as its own change.
 */
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const APPS = join(ROOT, "apps")

const REFLEXES: Array<[RegExp, string]> = [
  [/linear-gradient|bg-gradient|radial-gradient/u, "a gradient: hierarchy is type and spacing, not decoration"],
  [/backdrop-blur/u, "glassmorphism: surfaces are the design system's, flat"],
  [/tracking-\[|letter-spacing:\s*0\.\d+em/u, "tracked capitals: an eyebrow above a heading is a reflex, not hierarchy"],
  [/text-\[\d+(?:vw|vh)\]|font-size:[^;]*\dvw/u, "viewport-unit type: the type scale is the design system's"],
  [/animate-bounce|animate-ping/u, "decorative animation: motion decides first whether anything should animate"],
]

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === "node_modules" || entry.name === "dist" ? [] : sources(path)
    return /\.(?:astro|tsx|css)$/u.test(entry.name) ? [path] : []
  })

test("no app invents its own look: the slop reflexes stay out of app source", () => {
  const findings: string[] = []
  const apps = readdirSync(APPS).filter((app) => app !== "inventory" && app !== "jobs")
  for (const file of apps.flatMap((app) => sources(join(APPS, app, "src")))) {
    const text = readFileSync(file, "utf8")
    for (const [pattern, why] of REFLEXES) {
      if (pattern.test(text)) findings.push(`${file.slice(ROOT.length)}: ${why}`)
    }
  }
  assert.deepEqual(findings, [])
})
