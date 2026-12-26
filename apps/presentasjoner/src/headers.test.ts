// The built files' security headers are `vercel.json`'s now (there is no `public/_headers` on Vercel), and they must say what
// `@lmfaole/web/headers` says for the server's answers (`src/middleware.ts`), for every path under the base.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { SECURITY_HEADERS } from '@lmfaole/web/headers'

const app = (path: string): URL => new URL(`../${path}`, import.meta.url)

test('vercel.json gives /presentasjoner and everything under it the shared security headers', () => {
  const config: unknown = JSON.parse(readFileSync(app('vercel.json'), 'utf8'))
  assert.ok(typeof config === 'object' && config !== null && 'headers' in config && Array.isArray(config.headers))
  const bySource = new Map(
    config.headers.map((rule: { source: string; headers: { key: string; value: string }[] }) => [
      rule.source,
      Object.fromEntries(rule.headers.map((header) => [header.key, header.value])),
    ]),
  )
  assert.deepEqual(bySource.get('/presentasjoner/(.*)'), SECURITY_HEADERS)
  assert.deepEqual(bySource.get('/presentasjoner'), SECURITY_HEADERS)
})

test('there is no Cloudflare left in the app: no wrangler, no _headers, and the Vercel adapter is pinned', () => {
  assert.ok(!existsSync(app('wrangler.jsonc')))
  assert.ok(!existsSync(app('public/_headers')))
  const pkg: unknown = JSON.parse(readFileSync(app('package.json'), 'utf8'))
  assert.ok(typeof pkg === 'object' && pkg !== null && 'dependencies' in pkg && typeof pkg.dependencies === 'object' && pkg.dependencies !== null)
  const dependencies: Record<string, unknown> = { ...pkg.dependencies }
  assert.equal(dependencies['@astrojs/vercel'], '12.0.2')
  assert.equal(dependencies['@astrojs/cloudflare'], undefined)
  assert.equal(dependencies['wrangler'], undefined)
})
