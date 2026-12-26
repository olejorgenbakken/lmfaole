/**
 * What an app's `src/middleware.ts` is made of: `secured` gives every answer of the function the security headers (a built file has them
 * from the app's `vercel.json`), and `pageCache` marks the pages that are the same for every visitor for Vercel's CDN (`page-cache.ts`).
 * What is the app's own (an old address moved, a rate limit) comes before them, in the app.
 */

import { secure } from './headers.ts'
import { type Cacheable, cacheableResponse, PAGE_TTL, pageCacheControl } from './page-cache.ts'

/** As much of a request's context (Astro's `APIContext`) as the shared middleware and the apps' own read. */
export interface Context {
  readonly url: URL
  readonly request: Request
  readonly isPrerendered: boolean
  readonly locals: unknown
}
/** As much of Astro's `next` as is called: the page, drawn. */
export type Next = () => Promise<Response>

/** An answer of the function, from a middleware's arguments. */
export type Answer = (context: Context, next: Next) => Promise<Response>

/** The headers of an answer, where they can be changed in place (the answer the page made), or of a copy (one whose headers are fixed). */
export function withHeaders(response: Response, change: (headers: Headers) => void): Response {
  try {
    change(response.headers)
    return response
  } catch {
    const copy = new Response(response.body, response)
    change(copy.headers)
    return copy
  }
}

export interface PageCacheOptions {
  /** Whether a request's answer may be kept by the CDN (`cacheablePaths`, or the app's own). */
  cacheable: Cacheable
  /** For how many seconds the CDN may keep a page; `PAGE_TTL` by default. */
  ttl?: number
  /** Whether an answer may be kept; `cacheableResponse` by default, `cacheablePage` for HTML only. */
  keep?: (status: number, headers: Headers) => boolean
  /**
   * Kept for the apps that asked the Workers cache for one copy per query: the CDN keys on the whole address, query and all, so there
   * is nothing to choose. Ignored.
   */
  byQuery?: boolean
  /** Every answer that may be kept says so (`s-maxage`), on a cacheable path or not; by default only the cacheable paths. */
  everyPage?: boolean
  /**
   * A header that says the page was drawn by the function (`miss`): a page the CDN answers never reaches the function, so there is no
   * `hit` to mark here — Vercel's own `x-vercel-cache` says that.
   */
  marker?: string
  /** What an answer that is not kept says, where it says nothing of its own; by default nothing. */
  uncached?: string
}

/**
 * The page, drawn, marked for the CDN where it may be kept (`s-maxage`): the CDN answers the next visitor from its copy, so the
 * function is not asked again until the copy is old. Anything else is drawn anew and, where the app says, marked uncached.
 */
export function pageCache(options: PageCacheOptions): Answer {
  const { cacheable, ttl = PAGE_TTL, keep = cacheableResponse, everyPage = false, marker, uncached } = options
  return async (context, next) => {
    const response = await next()
    if ((everyPage || cacheable(context.request.method, context.url.pathname)) && keep(response.status, response.headers)) {
      return withHeaders(response, (headers) => {
        headers.set('Cache-Control', pageCacheControl(ttl))
        if (marker !== undefined) headers.set(marker, 'miss')
      })
    }
    if (uncached === undefined) return response
    return withHeaders(response, (headers) => {
      if (!headers.has('Cache-Control')) headers.set('Cache-Control', uncached)
    })
  }
}

/** The middleware: every answer of the function gets the security headers (`secure`, or the app's own); a built page is left alone, it has them from `vercel.json`. */
export function secured(answer: Answer, headers: (headers: Headers) => void = secure): Answer {
  return async (context, next) => (context.isPrerendered ? next() : withHeaders(await answer(context, next), headers))
}
