// `runtime.ts` is the server's end: it reads the `site` schema in Supabase through `readOr` (`@lmfaole/web/db`), with no items wherever
// the database has nothing or cannot answer. These tests hold it to that shape and to `readOr`'s fallback; the mapping of the rows
// themselves is `stored.test.ts`, and there is no database to ask in a test.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { readOr } from '@lmfaole/web/db'

const RUNTIME = readFileSync(new URL('./runtime.ts', import.meta.url), 'utf8')

test('runtime.ts reads the site schema through readOr, with no Cloudflare binding', () => {
  assert.ok(!RUNTIME.includes('cloudflare:workers'), 'no cloudflare:workers')
  assert.ok(!RUNTIME.includes('@lmfaole/web/d1'), 'no D1 reading')
  assert.match(RUNTIME, /from '@lmfaole\/web\/db'/u)
  assert.match(RUNTIME, /schema: 'site'/u)
})

test('the app is a Vercel project, not a Worker', () => {
  assert.ok(existsSync(new URL('../../vercel.json', import.meta.url)), 'vercel.json')
  assert.ok(!existsSync(new URL('../../wrangler.jsonc', import.meta.url)), 'no wrangler.jsonc')
})

test('where the database cannot answer, the items fall back instead of failing', async () => {
  const fallback = Symbol('fallback')
  const answer = await readOr({
    schema: 'site',
    what: 'site: the items (test)',
    ask: async () => {
      throw new Error('no such table')
    },
    fallback,
  })
  assert.equal(answer, fallback)
})
