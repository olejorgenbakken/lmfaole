import { readdir, readFile } from 'node:fs/promises'
import { error, log } from 'node:console'
import process from 'node:process'
import { join } from 'node:path'

const sourceRoot = 'src'
const sourceExtensions = new Set(['.ts', '.tsx'])
const forbiddenPatterns = [
  {
    pattern: /\bEyebrow\b|\buppercase\b/g,
    message: 'Eyebrow labels and uppercase eyebrow styling are not permitted in the interface.',
  },
  {
    pattern:
      /\b(?:bg|text|border|ring|outline|fill|stroke|decoration|divide)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)(?:-\d{2,3})?(?:\/\d{1,3})?\b/g,
    message: 'Use semantic design-token color utilities instead of palette-specific colors.',
  },
  {
    pattern: /\b(?:bg|text|border|ring|outline)-\[(?:#|rgb\(|rgba\(|hsl\(|hsla\()/g,
    message: 'Define custom colors as design tokens instead of arbitrary color values.',
  },
  {
    pattern: /\bbg-gradient-to-/g,
    message: 'Avoid decorative gradients; use the established surface and color tokens.',
  },
  {
    pattern: /\btext-\[\d+(?:\.\d+)?(?:px|rem|em)\]/g,
    message: 'Use the type scale tokens (text-xs/sm/base/lg/2xl/title), not arbitrary font sizes.',
  },
  {
    pattern: /\btext-justify\b|\btracking-(?:wide|wider|widest)\b|\bleading-none\b/g,
    message: 'Left-align text, keep tracking tight or normal, and never use leading-none (descenders clip).',
  },
  {
    pattern: /\b(?:p|m|gap|space-x|space-y)-\[[^\]]+\]/g,
    message: 'Spacing comes from the scale only; no arbitrary padding/margin/gap values.',
  },
  {
    pattern: /\bstyle\s*=/g,
    message: 'Avoid inline styles; use shared components and design tokens.',
  },
]

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) return collectFiles(path)
      return sourceExtensions.has(path.slice(path.lastIndexOf('.'))) ? [path] : []
    }),
  )
  return nested.flat()
}

const scopedPatterns = [
  {
    pattern: /\bshadow-(?!none\b)[a-z]+/g,
    allow: ['src/components/ui/dialog.tsx'],
    message: 'No decorative shadows; hierarchy comes from spacing and type. Dialog elevation is the only exception.',
  },
  {
    pattern: /\brounded-full\b/g,
    allow: ['src/components/ui/badge.tsx', 'src/components/ui/badge-variants.ts', 'src/components/ui/avatar.tsx'],
    message: 'Pills are reserved for badges/avatars; do not pill-shape ordinary controls or labels.',
  },
  {
    pattern: /\banimate-(?!spin\b|pulse\b)[a-z-]+/g,
    allow: [],
    message: 'Animation only for loading (spin/pulse); no decorative motion.',
  },
  {
    pattern: /\bBadge\b/g,
    allow: ['src/components/ui/badge.tsx'],
    message: 'Badges only for genuine exceptions; do not label ordinary content.',
  },
]

const files = await collectFiles(sourceRoot)
const violations = []

for (const file of files) {
  const content = await readFile(file, 'utf8')
  for (const { pattern, message, allow } of scopedPatterns) {
    if (allow.includes(file)) continue
    for (const match of content.matchAll(pattern)) {
      const line = content.slice(0, match.index).split('\n').length
      violations.push(`${file}:${line}: ${message}`)
    }
  }
  let cardDepth = 0
  for (const match of content.matchAll(/<Card(?:\s|>)|<\/Card>/g)) {
    cardDepth += match[0].startsWith('</') ? -1 : 1
    if (cardDepth > 1) {
      const line = content.slice(0, match.index).split('\n').length
      violations.push(`${file}:${line}: Nested cards are not permitted; use spacing and typography.`)
      break
    }
  }
  for (const { pattern, message } of forbiddenPatterns) {
    for (const match of content.matchAll(pattern)) {
      const line = content.slice(0, match.index).split('\n').length
      violations.push(`${file}:${line}: ${message}`)
    }
  }
}

if (violations.length > 0) {
  error('UI convention checks failed:')
  for (const violation of violations) error(`- ${violation}`)
  process.exitCode = 1
} else {
  log(`UI convention checks passed (${files.length} source files).`)
}
