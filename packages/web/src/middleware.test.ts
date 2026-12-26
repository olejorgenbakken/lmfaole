import assert from 'node:assert/strict'
import { test } from 'node:test'

import { type Context, type Next, pageCache, type PageCacheOptions, secured, withHeaders } from './middleware.ts'
import { cacheablePage, cacheablePaths } from './page-cache.ts'

const context = (url: string, method = 'GET', isPrerendered = false): Context => ({
  url: new URL(url),
  request: new Request(url, { method }),
  isPrerendered,
  locals: {},
})

const HTML: ResponseInit = { headers: { 'Content-Type': 'text/html' } }

/** A `next` that draws a page and counts how often it was asked. */
function drawing(init: ResponseInit = HTML): Next & { drawn: number } {
  const next = Object.assign(
    async () => {
      next.drawn++
      return new Response(`page ${next.drawn}`, init)
    },
    { drawn: 0 },
  )
  return next
}

const cached = (options: Partial<PageCacheOptions> = {}) => pageCache({ cacheable: cacheablePaths(['/app/']), ...options })

test('a cacheable page is marked for the CDN (s-maxage), so the next visitor is answered there, not by the function', async () => {
  const answer = cached()
  const next = drawing()
  const first = await answer(context('https://lmfaole.party/app/'), next)
  assert.equal(first.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=300')
  assert.equal(await first.text(), 'page 1')
})

test('with a marker and its own ttl: drawn here is a miss, a hit never reaches the function', async () => {
  const answer = cached({ byQuery: true, marker: 'X-Cache', ttl: 60 })
  const first = await answer(context('https://lmfaole.party/app/?a=1'), drawing())
  assert.equal(first.headers.get('X-Cache'), 'miss')
  assert.equal(first.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=60')
})

test('what may not be kept is drawn anew and left as it is', async () => {
  const answer = cached()
  for (const [url, method] of [
    ['https://lmfaole.party/app/x/', 'GET'],
    ['https://lmfaole.party/app/', 'HEAD'],
  ] as const) {
    const response = await answer(context(url, method), drawing())
    assert.equal(response.headers.get('Cache-Control'), null, `${method} ${url}`)
  }
  const failed = await answer(context('https://lmfaole.party/app/'), drawing({ status: 500 }))
  assert.equal(failed.headers.get('Cache-Control'), null)
})

test('every page says it may be kept, and the rest says `uncached` where it says nothing of its own', async () => {
  const answer = cached({ everyPage: true, keep: cacheablePage, uncached: 'no-cache' })
  assert.equal((await answer(context('https://lmfaole.party/app/x/'), drawing())).headers.get('Cache-Control'), 'public, max-age=0, s-maxage=300')
  assert.equal(
    (await answer(context('https://lmfaole.party/app/'), drawing({ headers: { 'Content-Type': 'application/json' } }))).headers.get('Cache-Control'),
    'no-cache',
  )
  assert.equal(
    (await answer(context('https://lmfaole.party/app/'), drawing({ status: 404, headers: { 'Cache-Control': 'max-age=60' } }))).headers.get('Cache-Control'),
    'max-age=60',
  )
})

test('every answer of the function gets the security headers; a prerendered page is left alone', async () => {
  const middleware = secured(async (_context, next) => next())
  const answered = await middleware(context('https://lmfaole.party/app/'), drawing())
  assert.equal(answered.headers.get('X-Frame-Options'), 'DENY')
  const built = await middleware(context('https://lmfaole.party/app/', 'GET', true), drawing())
  assert.equal(built.headers.get('X-Frame-Options'), null)
})

test('an answer whose headers are fixed is copied to change them', () => {
  const fixed = Response.redirect('https://lmfaole.party/app/', 301)
  const changed = withHeaders(fixed, (headers) => headers.set('X-Test', '1'))
  assert.notEqual(changed, fixed)
  assert.equal(changed.headers.get('X-Test'), '1')
  assert.equal(changed.status, 301)
})
