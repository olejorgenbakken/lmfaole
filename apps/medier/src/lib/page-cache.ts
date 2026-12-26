/**
 * The shared cache of a page (`src/middleware.ts`): every page is the same for every visitor (the owner's data; no cookie is read), so a page
 * that went well says Vercel's CDN may keep it for a minute (`s-maxage`, one copy per address with its query — the month and the kind are in
 * it) and the next visitor in that minute gets it without Postgres being read. There is no `caches.default` on Vercel and none is needed: the
 * `Cache-Control` header is the whole mechanism, and the CDN is the edge copy. The browser itself asks again each time (`max-age=0`); the
 * service worker keeps its own copy (`public/sw.js`). Only a whole page that went well: never an error, a redirect, or an answer that sets a
 * cookie or says it is not to be kept. Pure, with a test.
 */

/** For how many seconds a page may be kept by the CDN (and any shared cache). */
export const PAGE_TTL = 60

/** What a cacheable page says: the CDN keeps it for `PAGE_TTL`, and may serve it stale for a little while it is drawn anew behind the answer. */
export const PAGE_CACHE_CONTROL = `public, max-age=0, s-maxage=${PAGE_TTL}, stale-while-revalidate=${PAGE_TTL}`

/** An answer that is not kept anywhere without being asked again, where it says nothing of its own. */
export const UNCACHED_CACHE_CONTROL = 'no-cache'

/** Whether a request's answer may be kept by the CDN: a GET of a page under the site's `base`; never a built file or another path. */
export function cacheableRequest(method: string, pathname: string, base = '/'): boolean {
  if (method !== 'GET' || !pathname.startsWith(base)) return false
  if (pathname.startsWith(`${base}_astro/`)) return false
  return !/\.[a-z0-9]+$/iu.test(pathname)
}

/** Whether an answer may be kept: a whole HTML page that went well, sets no cookie and does not say it is private or not to be kept. */
export function cacheableAnswer(status: number, headers: Headers): boolean {
  if (status !== 200 || headers.has('Set-Cookie')) return false
  if (/\b(no-store|private)\b/iu.test(headers.get('Cache-Control') ?? '')) return false
  return (headers.get('Content-Type') ?? '').includes('text/html')
}

/**
 * The `Cache-Control` an answer should carry, or `null` to leave its own alone: a cacheable page says the CDN may keep it, anything else
 * that says nothing of its own is asked for anew.
 */
export function cacheControlFor(request: { method: string; pathname: string; base?: string }, answer: { status: number; headers: Headers }): string | null {
  if (cacheableRequest(request.method, request.pathname, request.base) && cacheableAnswer(answer.status, answer.headers)) return PAGE_CACHE_CONTROL
  return answer.headers.has('Cache-Control') ? null : UNCACHED_CACHE_CONTROL
}
