import { WEB_ANALYTICS_CSP } from '@lmfaole/designsystem/lib/cloudflare'
import { secured, withHeaders } from '@lmfaole/web/middleware'

import { countsAgainstLimit, createLimiter, secure, tooMany, visitorKey } from './lib/guard'
import { movedTo } from './lib/media'
import { cacheControlFor } from './lib/page-cache'

/**
 * One limiter for the function's lifetime (`lib/guard` says what it can and cannot promise on Vercel, and the Firewall rule that is the
 * global limit at cutover).
 */
const limiter = createLimiter()

/**
 * Every answer has the security headers (`lib/guard`); a built file has them from `vercel.json`. The answer, unless the visitor is over the
 * limit: an old address moved, or the page — which, being the same for every visitor, says Vercel's CDN may keep it for a minute
 * (`lib/page-cache`), one copy for each address with its query.
 */
export const onRequest = secured(
  async (context, next) => {
    const { pathname } = context.url
    if (countsAgainstLimit(pathname, import.meta.env.BASE_URL) && !limiter.allow(visitorKey(context.request.headers))) return tooMany()
    // The pages of before (a medium, a week, a month, an artist, a film, a game) lead to the stream, in one step (`lib/media`).
    const moved = movedTo(import.meta.env.BASE_URL, pathname)
    if (moved !== null) return new Response(null, { status: 301, headers: { Location: moved, 'Cache-Control': 'public, max-age=3600' } })
    const answer = await next()
    const cacheControl = cacheControlFor({ method: context.request.method, pathname, base: import.meta.env.BASE_URL }, answer)
    return cacheControl === null ? answer : withHeaders(answer, (headers) => headers.set('Cache-Control', cacheControl))
  },
  (headers) => secure(headers, WEB_ANALYTICS_CSP),
)
