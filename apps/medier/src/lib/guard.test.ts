import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { countsAgainstLimit, createLimiter, secure, visitorKey } from './guard.ts'

test('a page counts against the limit, an old address too, a built file against none', () => {
  assert.ok(countsAgainstLimit('/'))
  assert.ok(countsAgainstLimit('/musikk/album/a-b/'))
  assert.ok(!countsAgainstLimit('/_astro/client.abc123.js'))
  assert.ok(!countsAgainstLimit('/favicon.png'))
})

test("under the site's base, its built files are known by their paths there", () => {
  assert.ok(!countsAgainstLimit('/medier/_astro/client.abc123', '/medier/'))
  assert.ok(countsAgainstLimit('/medier/musikk/', '/medier/'))
})

test('the limiter allows so many pages a window for one address, then no more until the window passes; another address is its own', () => {
  const limiter = createLimiter({ pages: 3, windowMs: 60_000 })
  assert.ok(limiter.allow('a', 0))
  assert.ok(limiter.allow('a', 1_000))
  assert.ok(limiter.allow('a', 2_000))
  assert.ok(!limiter.allow('a', 3_000))
  assert.ok(limiter.allow('b', 3_000))
  assert.ok(limiter.allow('a', 60_000))
})

test('the visitor is the first forwarded address, else the real-ip header, else unknown', () => {
  assert.equal(visitorKey(new Headers({ 'x-forwarded-for': '203.0.113.1, 10.0.0.1' })), '203.0.113.1')
  assert.equal(visitorKey(new Headers({ 'x-real-ip': '203.0.113.2' })), '203.0.113.2')
  assert.equal(visitorKey(new Headers()), 'unknown')
})

test("the policy keeps what it shut, lets scripts come only from the site and the beacon, and does not change an answer's own", () => {
  const headers = new Headers()
  secure(headers, { script: 'https://static.cloudflareinsights.com', connect: 'https://cloudflareinsights.com' })
  const policy = headers.get('Content-Security-Policy') ?? ''
  for (const part of [
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com",
    "connect-src 'self' https://vitals.vercel-insights.com https://cloudflareinsights.com",
  ])
    assert.ok(policy.includes(part), part)
  assert.ok(!policy.includes('img-src'))
  assert.equal(headers.get('X-Frame-Options'), 'DENY')
  const own = new Headers({ 'Content-Security-Policy': "default-src 'none'" })
  secure(own, { script: 'https://s', connect: 'https://c' })
  assert.equal(own.get('Content-Security-Policy'), "default-src 'none'")
})
