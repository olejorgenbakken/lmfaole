// Deterministic rules: microcopy, tokens, migrations, security headers,
// bundle budget. Each rule fails CI; exceptions must be listed here with reason.
import { readdir, readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import process from 'node:process'
import { error, log } from 'node:console'

const violations = []
const fail = (where, msg) => violations.push(`${where}: ${msg}`)

async function walk(dir, exts) {
  const out = []
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) out.push(...(await walk(p, exts)))
    else if (exts.some((x) => p.endsWith(x))) out.push(p)
  }
  return out
}

// Microcopy + token strictness in app screens (ui primitives are vendored)
function checkMicrocopy(file, s) {
  if (file.includes('components/ui/')) return
  for (const m of s.matchAll(/>([^<>{}]+)</g)) {
    const text = m[1].trim()
    if (!/^[A-ZÆØÅa-zæøå0-9]/.test(text) || text.includes('(')) continue
    if (text.includes('!')) fail(file, `Exclamation in UI copy: "${text}"`)
    if (/vennligst/i.test(text)) fail(file, `Filler word in UI copy: "${text}"`)
  }
  for (const m of s.matchAll(/\b[a-z-]+-\[[^\]]+\]/g)) {
    fail(file, `Arbitrary Tailwind value ${m[0]}; add a token instead`)
  }
}

for (const file of await walk('src', ['.tsx'])) {
  checkMicrocopy(file, await readFile(file, 'utf8'))
}

// Migration lint
for (const file of await walk('supabase/migrations', ['.sql'])) {
  const name = file.split('/').pop()
  if (!/^\d{14}_[a-z0-9_]+\.sql$/.test(name)) fail(file, 'Migration name must be <14-digit timestamp>_<snake_case>.sql')
  const s = (await readFile(file, 'utf8')).toLowerCase()
  if (s.includes('create table') && !s.includes('enable row level security')) fail(file, 'New table without RLS enablement in same migration')
  if (s.includes('security definer') && !s.includes('set search_path')) fail(file, 'SECURITY DEFINER without fixed search_path')
  if (s.includes('security definer') && s.includes('create function') && !s.includes('auth.uid()') && !s.includes('revoke'))
    fail(file, 'SECURITY DEFINER function needs auth guard or explicit revoke/grant')
}

// Security headers must stay in vercel.json
const vercel = JSON.parse(await readFile('vercel.json', 'utf8'))
const headers = JSON.stringify(vercel.headers ?? [])
for (const h of ['Content-Security-Policy', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy']) {
  if (!headers.includes(h)) fail('vercel.json', `Missing security header ${h}`)
}

// Bundle budget (only when dist exists, i.e. after build in CI)
try {
  let js = 0,
    css = 0
  for (const f of await walk('dist/assets', ['.js', '.css'])) {
    const gz = gzipSync(await readFile(f)).length
    if (f.endsWith('.js')) js += gz
    else css += gz
  }
  if (js > 160_000) fail('dist', `JS gzip ${js}B exceeds 160kB budget`)
  if (css > 12_000) fail('dist', `CSS gzip ${css}B exceeds 12kB budget`)
} catch {
  /* no dist yet */
}

if (violations.length > 0) {
  error('Deterministic checks failed:')
  for (const v of violations) error(`- ${v}`)
  process.exitCode = 1
} else log('Deterministic checks passed.')
