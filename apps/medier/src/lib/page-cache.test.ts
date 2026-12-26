import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { cacheableRequest, cacheControlFor, PAGE_CACHE_CONTROL, UNCACHED_CACHE_CONTROL } from './page-cache.ts'

test('a GET of a page under the base may be kept, with its query; built files, other methods and other paths may not', () => {
  for (const path of ['/medier/', '/medier/?for=2026-10&type=film', '/medier/offline/'])
    assert.ok(cacheableRequest('GET', new URL(path, 'https://x').pathname, '/medier/'), path)
  assert.ok(!cacheableRequest('POST', '/medier/', '/medier/'))
  assert.ok(!cacheableRequest('HEAD', '/medier/', '/medier/'))
  assert.ok(!cacheableRequest('GET', '/medier/_astro/page.js', '/medier/'))
  assert.ok(!cacheableRequest('GET', '/medier/sw.js', '/medier/'))
  assert.ok(!cacheableRequest('GET', '/medier/manifest.webmanifest', '/medier/'))
  assert.ok(!cacheableRequest('GET', '/annet/', '/medier/'))
})

test('a page that went well says the CDN may keep it; an error, a cookie or a private answer is asked for anew', () => {
  const page = { method: 'GET', pathname: '/medier/', base: '/medier/' }
  const html = (more: Record<string, string> = {}) => new Headers({ 'Content-Type': 'text/html; charset=utf-8', ...more })
  assert.equal(cacheControlFor(page, { status: 200, headers: html() }), PAGE_CACHE_CONTROL)
  assert.ok(PAGE_CACHE_CONTROL.includes('s-maxage=60'))
  assert.equal(cacheControlFor(page, { status: 404, headers: html() }), UNCACHED_CACHE_CONTROL)
  assert.equal(cacheControlFor(page, { status: 200, headers: html({ 'Set-Cookie': 'seen=1' }) }), UNCACHED_CACHE_CONTROL)
  assert.equal(cacheControlFor(page, { status: 200, headers: html({ 'Cache-Control': 'private' }) }), null)
  assert.equal(cacheControlFor(page, { status: 200, headers: new Headers({ 'Content-Type': 'application/json' }) }), UNCACHED_CACHE_CONTROL)
})
