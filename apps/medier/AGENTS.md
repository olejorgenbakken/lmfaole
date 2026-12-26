# AGENTS.md

A public site on Vercel: never commit a key or a token. Every setting is listed once in `src/lib/settings.ts` (environment variables of the
Vercel project; the Supabase service-role key is server-side only, never `PUBLIC_`-prefixed). Kept small on purpose; read `README.md` first.

- UI follows the design system's skills in `.claude/skills/` (`npm run skills`, checked in CI): components and tokens only, no `className`,
  `style` or stylesheet of our own, Norwegian bokmål on screen, run `designsystem-review` before calling UI work done. Motion and haptics too: brand motion only through the design system's
  signature parts, page changes by `transitionAttributes()` on `<html>`, buzzes by `data-haptic` or the components
  (README, «Brand»); no animation, duration or vibration of our own.
- Data: the site writes nothing. It is a reader of the Supabase Postgres schemas `music`, `watching` and `gameplay`
  (`packages/db/{music,watching,gameplay}/migrations-pg`), only `SELECT`, never a write or a migration: the queries are `src/lib/stored.ts`
  (named columns, schema-qualified, `$1`-bound to one month, capped, a batch per schema, tested against a fake `Database` with fixture rows),
  the server's end `src/lib/runtime.ts` (`readOr` of `@lmfaole/web/db` by schema: a schema that cannot answer gives no lines). No source is
  called when a page is drawn. Keep it so: a line that needs more than the schemas have is a link out, never a fetch.
- One page: the stream (`src/pages/index.astro`, made by `src/lib/stream.ts`, pure, with a test), and `404.astro` and `offline.astro`. No page of our own for an artist, an album, a film, a
  person or a game, now or later: what a line cannot say, the service it links to says. No Wrapped, no counts, no charts, no «spiller nå». The month and the kind are in the address
  (`?for=2026-11`, `?type=film`); a picture is only one the schemas already point to (`TimelineEvent.picture`). An old address leads to the stream with a 301 (`movedTo` in `src/lib/media.ts`).
- What it shares with the other Astro apps (the Astro config with the Vercel adapter, database reading, `secure`, the stylesheet, the tsconfig, the document and the 404: `document.astro`/`not-found.astro`
  with medier's brand and head through `attributes` and the slot `head`) is `packages/web` (`@lmfaole/web`); what is medier's own (the stream, the old addresses, the page cache's headers, the rate limit, the CSP with analytics) stays in `src/lib/`.
- The site is <https://lmfaole.party/medier/>: Astro's `base` `/medier`, on an origin shared with other apps (`/`, `/jobb/`, `/cv`, `/design/`). Nothing of the site leaves
  `/medier/`: every address of its own through `import.meta.env.BASE_URL` (never a hard-coded `/…`), every cookie with `Path=/medier/` (the install offer's `seen`, `src/components/install-offer.tsx`), the service worker's scope and caches
  (`public/sw.js`, only its own `medier-…` caches), the manifest and `vercel.json`'s headers.
- `CF_BEACON_TOKEN` is a public environment variable of the Vercel project, and the CSP is built in `src/lib/guard.ts` (never loosen it beyond the site and the beacon); `vercel.json` says the same for the built files, and a test holds them together. See the README's «Vercel and Supabase» for the rate limit's two layers and what is deliberately not used.
- The site is public and shows only the owner's data, the same for every visitor: no forms, no settings, and the server never reads a cookie, so a page may be kept in a shared cache (`src/middleware.ts`,
  `src/lib/page-cache.ts`: `s-maxage` for Vercel's CDN, no `caches.default`). Text on screen is neutral bokmål: no «du»/«din», no first person, not the owner's name.
- Check before saying done: `npm test`, `npm run typecheck`, `npm run build`, and look at the page in a browser (`npm run dev`, or `npm run preview` for the built site), phone width too.
