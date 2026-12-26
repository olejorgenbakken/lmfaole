// The built files get their security headers from `vercel.json` (Vercel serves them, so no middleware runs for them); the answers drawn
// here get the same from `@lmfaole/web/headers` in `src/middleware.ts`. This holds the two to saying the same, for this app's paths only.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SPEED_INSIGHTS_SECURITY_HEADERS } from '@lmfaole/web/headers'

import config from '../vercel.json' with { type: 'json' }

test('vercel.json gives the built files the same security headers as the drawn answers', () => {
  assert.deepEqual(config.headers.map((rule) => rule.source).toSorted(), ['/(.*)'])
  for (const rule of config.headers)
    assert.deepEqual(Object.fromEntries(rule.headers.map((header) => [header.key, header.value])), SPEED_INSIGHTS_SECURITY_HEADERS, rule.source)
})
