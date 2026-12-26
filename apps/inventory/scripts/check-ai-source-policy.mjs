import { readdir, readFile } from 'node:fs/promises'
import { error, log } from 'node:console'
import process from 'node:process'
import { extname, join } from 'node:path'

const root = 'src'
const extensions = new Set(['.ts', '.tsx'])
const violations = []

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) return collect(path)
      return extensions.has(extname(path)) ? [path] : []
    }),
  )
  return nested.flat()
}

for (const file of await collect(root)) {
  const source = await readFile(file, 'utf8')
  const lines = source.split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const number = index + 1
    if (/eslint-disable(?:-next-line|-line)?\b/.test(line)) {
      violations.push(`${file}:${number}: ESLint suppressions are prohibited in application source; fix the rule or document a narrow config exception.`)
    }
    if (/@ts-ignore\b|@ts-nocheck\b/.test(line)) {
      violations.push(`${file}:${number}: @ts-ignore and @ts-nocheck are prohibited; use a validated type or a documented @ts-expect-error.`)
    }
    if (/@ts-expect-error\b/.test(line) && !/@ts-expect-error\s+\S.{9,}/.test(line)) {
      violations.push(`${file}:${number}: @ts-expect-error requires an explanation of at least 10 characters on the same line.`)
    }
    if (/\bconsole\.(?:log|debug|info)\s*\(/.test(line)) {
      violations.push(`${file}:${number}: Remove debug logging from application source; never log private content.`)
    }
    if (/\b(?:eval\s*\(|new\s+Function\s*\()/.test(line)) {
      violations.push(`${file}:${number}: Dynamic code execution is prohibited.`)
    }
    if (/dangerouslySetInnerHTML\s*=/.test(line)) {
      violations.push(`${file}:${number}: HTML injection requires a reviewed, centralized sanitizer; do not use it directly in UI source.`)
    }
    if (/\bfetch\s*\(/.test(line) && /src\/(?:screens|components)\//.test(file)) {
      violations.push(`${file}:${number}: Components must use the typed data/API layer instead of calling fetch directly.`)
    }
  }
}

if (violations.length > 0) {
  error('AI source policy checks failed:')
  for (const violation of violations) error(`- ${violation}`)
  process.exitCode = 1
} else {
  log('AI source policy checks passed.')
}
