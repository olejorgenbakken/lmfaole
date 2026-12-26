/**
 * The security headers of every answer of an app: the function's (`secured` in `middleware.ts`) and the built files' (the app's
 * `vercel.json`, which must say the same: `testVercelHeaders` in `testing.ts`; an app not yet moved says it in `public/_headers`).
 * Nothing is loaded from another site, so everything is `'self'`; inline scripts and styles are Astro's islands and hydration. Pure.
 */

const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
}

/**
 * The same headers for an app with Vercel Speed Insights (forside, medier): its beacon reports to
 * `vitals.vercel-insights.com`, so `connect-src` lets that one origin in and nothing else changes.
 */
export const SPEED_INSIGHTS_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  ...SECURITY_HEADERS,
  'Content-Security-Policy': CONTENT_SECURITY_POLICY.replace("connect-src 'self'", "connect-src 'self' https://vitals.vercel-insights.com"),
}

/** Sets the headers an answer does not already have: these, or an app's own (medier's policy lets in the analytics beacon). */
export function secure(headers: Headers, rules: Readonly<Record<string, string>> = SECURITY_HEADERS): void {
  for (const [name, value] of Object.entries(rules)) if (!headers.has(name)) headers.set(name, value)
}

/** The `vercel.json` headers entry that gives the built files under `source` (`/design/(.*)`) the security headers. */
export function vercelHeaders(source: string): { source: string; headers: { key: string; value: string }[] } {
  return { source, headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })) }
}

/** The headers of one path pattern in a `_headers` file (an app not yet moved to Vercel). */
export function headersFileRules(text: string, pattern: string): Record<string, string> {
  const rules: Record<string, string> = {}
  let inside = false
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue
    if (!/^\s/.test(line)) {
      inside = line.trim() === pattern
      continue
    }
    if (!inside) continue
    const colon = line.indexOf(':')
    rules[line.slice(0, colon).trim()] = line.slice(colon + 1).trim()
  }
  return rules
}

/** A `_headers` file that gives the built files under `pattern` the security headers, after a comment that says why (`npm run new-app` writes it). */
export function headersFile(pattern: string, comment: string): string {
  return [`# ${comment}`, pattern, ...Object.entries(SECURITY_HEADERS).map(([name, value]) => `  ${name}: ${value}`), ''].join('\n')
}
