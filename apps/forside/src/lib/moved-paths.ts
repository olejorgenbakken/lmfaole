/**
 * Paths that moved. Forside owns `lmfaole.party/*`, so a request for an old path lands on it; `movedTo` says where it went, so a
 * bookmark keeps working. The media pages are the `medier` app's now, at `/medier/` (proxied to its own project by the rewrites in `vercel.json`, so `/medier/…` never reaches this app): one stream with its kind in the address (`?type=musikk`), so an old page goes straight
 * there. The start page (`/start`) is gone; its bookmarks go to `/jobb/`. A path that never was ours returns `null`
 * and is answered as usual.
 */

/** `[from, to]`: a path that moved and its new home, as the page serves it (its trailing slash, its query). */
const MOVED: readonly (readonly [string, string])[] = [
  ['/media', '/medier/'],
  ['/alle-apper', '/medier/'],
  ['/musikk', '/medier/?type=musikk'],
  ['/film', '/medier/?type=film'],
  ['/start', '/jobb/'],
]

/** Where `pathname` went, or `null` when it did not move. What came after an old app's path is dropped: the new app's addresses are its own. */
export function movedTo(pathname: string): string | null {
  for (const [from, to] of MOVED) if (pathname === from || pathname === `${from}/` || pathname.startsWith(`${from}/`)) return to
  return null
}

/** The site's one host: `www.lmfaole.party` (routed to this app too) goes to the same address there. */
export function canonicalUrl(url: URL): string | null {
  if (url.hostname !== 'www.lmfaole.party') return null
  return `https://lmfaole.party${url.pathname}${url.search}`
}
