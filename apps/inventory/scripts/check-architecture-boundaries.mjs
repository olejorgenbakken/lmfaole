// Architecture boundary: only src/lib/supabase.ts may construct the Supabase
// client, and only src/lib/api.ts (and supabase.ts's own test) may import it. Everything else goes
// through the typed API layer. Regex-based so it does not depend on the
// TypeScript compiler API, which changed shape in TypeScript 7.
import { readdir, readFile } from 'node:fs/promises'
import process from 'node:process'
import { extname, resolve, relative, sep } from 'node:path'

const sourceRoot = resolve('src')
const violations = []

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = resolve(directory, entry.name)
      if (entry.isDirectory()) return collect(path)
      return ['.ts', '.tsx'].includes(extname(path)) ? [path] : []
    }),
  )
  return nested.flat()
}

for (const file of await collect(sourceRoot)) {
  const filePath = relative(sourceRoot, file).split(sep).join('/')
  const text = await readFile(file, 'utf8')
  for (const match of text.matchAll(/(?:from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g)) {
    const moduleName = match[1]
    if (moduleName === '@supabase/supabase-js' && filePath !== 'lib/supabase.ts') {
      violations.push(`${filePath}: Supabase client construction belongs only in src/lib/supabase.ts.`)
    }
    if (
      /supabase(\.ts)?$/.test(moduleName) &&
      moduleName.startsWith('.') &&
      filePath !== 'lib/api.ts' &&
      filePath !== 'lib/supabase.ts' &&
      filePath !== 'lib/supabase.test.ts'
    ) {
      violations.push(`${filePath}: Import the typed API layer; do not access the Supabase client directly.`)
    }
  }
}

if (violations.length > 0) {
  console.error(violations.join('\n'))
  process.exit(1)
}
console.info('Architecture boundary checks passed.')
