// `runtime.ts` reads Supabase through `@lmfaole/web/db` (the shared package), so it is not imported here: these tests hold the app's own
// Vercel surface to what the runtime and the middleware need. The built files' headers are `vercel.json`'s and must say what `guard.ts` says
// for the server's answers; there is no Worker any more, so no `wrangler.jsonc`, no `public/_headers` and no Cloudflare dependency.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { WEB_ANALYTICS_CSP } from '@lmfaole/designsystem/lib/cloudflare'

import { securityHeaders } from './guard.ts'

const app = (path: string): URL => new URL(`../../${path}`, import.meta.url)
const readJson = (path: string): unknown => JSON.parse(readFileSync(app(path), 'utf8'))

interface HeaderRule {
  source: string
  headers: { key: string; value: string }[]
}

const rules = (): HeaderRule[] => {
  const config = readJson('vercel.json')
  assert.ok(typeof config === 'object' && config !== null && 'headers' in config && Array.isArray(config.headers))
  return config.headers
}

test('vercel.json gives every path under /medier the security headers the middleware gives, and the built files their cache rules', () => {
  const bySource = new Map(rules().map((rule) => [rule.source, Object.fromEntries(rule.headers.map((header) => [header.key, header.value]))]))
  assert.deepEqual(bySource.get('/medier/(.*)'), securityHeaders(WEB_ANALYTICS_CSP))
  assert.deepEqual(bySource.get('/medier'), securityHeaders(WEB_ANALYTICS_CSP))
  assert.equal(bySource.get('/medier/sw.js')?.['Cache-Control'], 'no-cache')
  assert.equal(bySource.get('/medier/manifest.webmanifest')?.['Content-Type'], 'application/manifest+json')
  assert.equal(bySource.get('/medier/icons/(.*)')?.['Cache-Control'], 'public, max-age=31536000, immutable')
})

test('there is no Cloudflare left in the app: no wrangler, no _headers, and the Vercel adapter is pinned', () => {
  assert.ok(!existsSync(app('wrangler.jsonc')))
  assert.ok(!existsSync(app('public/_headers')))
  const pkg = readJson('package.json')
  assert.ok(typeof pkg === 'object' && pkg !== null && 'dependencies' in pkg && typeof pkg.dependencies === 'object' && pkg.dependencies !== null)
  const dependencies: Record<string, unknown> = { ...pkg.dependencies }
  assert.equal(dependencies['@astrojs/vercel'], '12.0.2')
  assert.equal(dependencies['@astrojs/cloudflare'], undefined)
  assert.equal(dependencies['wrangler'], undefined)
})
