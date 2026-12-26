import { defineMiddleware } from 'astro:middleware'

import { secure, SPEED_INSIGHTS_SECURITY_HEADERS } from '@lmfaole/web/headers'
import { pageCache, secured } from '@lmfaole/web/middleware'
import { cacheablePaths } from '@lmfaole/web/page-cache'

import { canonicalUrl, movedTo } from './lib/moved-paths'

/** The pages drawn with what Supabase says (the front page, `/ordliste`) say `s-maxage`, so a shared cache keeps them for a few minutes; they read no query, so one copy serves every address of each. */
const cached = pageCache({ cacheable: cacheablePaths(['/', '/ordliste']) })

/** What the app answers itself (the pages drawn from Supabase, an old address, the 404) gets the security headers; a built page has them from `vercel.json`. */
const page = secured(
  async (context, next) => {
    const moved = movedTo(context.url.pathname)
    if (moved !== null) return new Response(null, { status: 301, headers: { Location: moved, 'Cache-Control': 'public, max-age=3600' } })
    return cached(context, next)
  },
  // Speed Insights reports to vitals.vercel-insights.com; the drawn answers say the same as vercel.json.
  (headers) => secure(headers, SPEED_INSIGHTS_SECURITY_HEADERS),
)

/** The site's one address first (`www.` to the bare name), for a built page too. */
export const onRequest = defineMiddleware((context, next) => {
  const canonical = canonicalUrl(context.url)
  if (canonical !== null) return new Response(null, { status: 301, headers: { Location: canonical, 'Cache-Control': 'public, max-age=86400' } })
  return page(context, next)
})
