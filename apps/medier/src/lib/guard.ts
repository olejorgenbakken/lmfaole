/**
 * What keeps a stranger from spending the site's database reads (`src/middleware.ts`), and the security headers every answer has (this site's
 * rules, given to `@lmfaole/web/headers`' `secure`).
 *
 * The rate limit was Cloudflare Workers' `ratelimits` binding, counted at the edge for the whole account. Vercel has no such binding in code:
 * the replacement is two layers. (1) The limiter here, in the function's memory: exact for one warm instance, best-effort across instances
 * (each counts its own visitors, and a cold start forgets), which still stops one address hammering one instance. (2) At cutover, a Vercel
 * Firewall rate-limiting rule on the project — path starts with `/medier`, 60 requests per minute per IP, action deny (429) — is the global
 * limit; it is dashboard configuration, so it is written down in the README's cutover steps rather than pretended to be code. The page cache
 * (`lib/page-cache`) does most of the work either way: a cached page reads no database at all. Pure but for the limiter's clock, with a test.
 */

import { secure as secureWith } from '@lmfaole/web/headers'

/** Pages a minute for one address, as the Workers binding had it. */
export const LIMIT = { pages: 60, windowMs: 60_000 } as const

/** Whether a request counts against the limit: a built file never does, a page does; the paths under the site's `base`. */
export function countsAgainstLimit(pathname: string, base = '/'): boolean {
  return !(pathname.startsWith(`${base}_astro/`) || /\.[a-z0-9]+$/iu.test(pathname))
}

/** A visitor's address, as Vercel forwards it (`x-forwarded-for`, the first hop is the visitor); `unknown` where there is none. */
export function visitorKey(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded === undefined || forwarded === '' ? (headers.get('x-real-ip') ?? 'unknown') : forwarded
}

export interface Limiter {
  /** Whether this address may have another page now; asking counts the page. */
  allow(key: string, now?: number): boolean
}

/**
 * A fixed-window limiter in memory: `pages` a `windowMs` for each key. The map is pruned as windows pass and capped, so a flood of addresses
 * cannot grow it without bound — past the cap the oldest window goes, which only ever lets a stranger start again, never locks a reader out.
 */
export function createLimiter({ pages, windowMs }: { pages: number; windowMs: number } = LIMIT, cap = 10_000): Limiter {
  const windows = new Map<string, { start: number; count: number }>()
  const prune = (now: number): void => {
    if (windows.size < cap) return
    for (const [old, window] of windows) if (now - window.start >= windowMs) windows.delete(old)
    if (windows.size >= cap) windows.delete(windows.keys().next().value ?? '')
  }
  return {
    allow(key, now = Date.now()) {
      const seen = windows.get(key)
      if (seen === undefined || now - seen.start >= windowMs) {
        prune(now)
        windows.set(key, { start: now, count: 1 })
        return true
      }
      seen.count += 1
      return seen.count <= pages
    },
  }
}

export const RETRY_AFTER = 60

/** The answer to a visitor over the limit. */
export const tooMany = (): Response =>
  new Response('For mange forespørsler på kort tid. Vent et minutt og prøv igjen.\n', {
    status: 429,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': String(RETRY_AFTER), 'Cache-Control': 'no-store' },
  })

/** The origins a third party's script comes from and reports to, as the design system's `WEB_ANALYTICS_CSP` (`lib/cloudflare`) says them. */
export interface ScriptOrigins {
  script: string
  connect: string
}

/**
 * No framing (clickjacking), no `<base>` or plugin of another site's, forms to this site only; scripts only of this site (Astro's are inline and under `/_astro/`) and Web Analytics' beacon,
 * and the page connects only to this site and to where the beacon reports. Pictures are not limited: the pictures are many sites' own.
 */
export function contentSecurityPolicy(analytics: ScriptOrigins): string {
  // Speed Insights' beacon reports to vitals.vercel-insights.com, beside the analytics beacon.
  return `frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'self' 'unsafe-inline' ${analytics.script}; connect-src 'self' https://vitals.vercel-insights.com ${analytics.connect}`
}

export const securityHeaders = (analytics: ScriptOrigins): Readonly<Record<string, string>> => ({
  'Content-Security-Policy': contentSecurityPolicy(analytics),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
})

/** The security headers, where the answer has none of its own. */
export const secure = (headers: Headers, analytics: ScriptOrigins): void => secureWith(headers, securityHeaders(analytics))
