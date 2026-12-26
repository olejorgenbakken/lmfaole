# medier

Musikk, film, TV og spill i én strøm: en side på Vercel, <https://lmfaole.party/medier/>, laget med designsystemet
[`@lmfaole/designsystem`](https://github.com/lmfaole/lmfaole/tree/main/packages/designsystem).

## How it works

- **One page, one stream.** `/medier/` is everything heard, watched and played in a month, newest first, as the design system's `Timeline`: a heading
  for each day, one line for each play, viewing or session of play, and a run of one album or one show folded («Vis 9 spor til»). Each line links out to
  where it came from: a song to Last.fm, a film or an episode to Trakt, a diary entry to Letterboxd, a game to Steam's store or RetroAchievements. There
  is no page of our own for anything: an artist, an album, a film, a person or a game has more on the service than a page here could say, so the line is
  the link. Besides it there are only `404.astro` and `offline.astro`.
- **The address is the view** (`src/lib/stream.ts`). `?for=2026-11` is the month (a calendar month in Oslo, `src/lib/months.ts`), this month without it;
  `?type=musikk|film|tv|spill` narrows it to one kind (`FilterChips`, links, no script). At the foot, `Pager` goes to the month before and, but for this
  month, the one after: a month is the stream's natural group, so there is no «page 2» and no endless scroll. A month that is no month or has not begun,
  or a kind there is none of, is the 404. A month with nothing of the kind is `EmptyState reason="nothing-yet"` («Ingen filmer ennå»).
- **Only Supabase Postgres** (`src/lib/stored.ts`, `src/lib/runtime.ts`). The site reads the `music`, `watching` and `gameplay` schemas
  (`packages/db/{music,watching,gameplay}/migrations-pg`; the activity job copies ListenBrainz's listens, Trakt's history, Letterboxd's diary and
  Steam's and RetroAchievements' play into them) through `@lmfaole/web/db`, and asks no source itself when a page is drawn. The stream is as fresh
  as the activity job's last run, on purpose. Four queries in three round trips (a batch per schema), each bound to the month and capped
  (1 000 listens, 300 Trakt entries, 300 diary entries, 200 sessions), and only the schema a kind needs is asked:

  | Schema | Query | The link out | The picture |
  | --- | --- | --- | --- |
  | `music` | `listens` by `listened_at` (the key's order) | `last.fm/music/<artist>/_/<song>` | the Cover Art Archive's cover by `release_mbid` |
  | `watching` | `watches` (Trakt's slug from `raw`) and `letterboxd` (by `watched_on`, a day) | `trakt.tv/movies/…`, `/shows/…/seasons/…/episodes/…`, or the diary entry's `link` | Letterboxd's `poster` |
  | `gameplay` | the `sessions` view by `last_seen`, with the game's name | `store.steampowered.com/app/<id>/`, `retroachievements.org/game/<id>` | Steam's header from its CDN, by the app id |

  A picture is only one the schemas already point to: a film or an episode from Trakt alone, and a RetroAchievements game, keep an empty frame of their shape,
  so the words of every line start at the same place (`TimelineEvent.picture`, design system 10.3.0). A film in Trakt's history and Letterboxd's diary
  on the same day in Oslo (by TMDB's id) is one line, Letterboxd's (its poster, its link, its stars), at Trakt's minute. A session from
  RetroAchievements has no length (the service does not count minutes). A schema that is not configured, has no tables yet or cannot answer gives
  no lines and the others still show (`readOr` of `@lmfaole/web/db` logs anything but a missing table). What the owner logged by hand (`film_log`,
  `tv_log`, `loves`, `ratings`, the dumps) stays in the schemas, not shown here.
- **Old addresses** (`src/lib/media.ts`, `src/middleware.ts`): every page of before leads to the stream in one 301: a medium's pages to its kind
  (`/musikk/…` → `?type=musikk`), a month's to that month (`/film/maned/2026-10/` → `?for=2026-10&type=film`), a week's to the month its Monday is in,
  the shared `/historikk/`, `/uke/…` and `/maned/…` of before to the music's, and a person or film and TV together (`/film-og-tv/…`) to every kind.
- **The same for every visitor.** No cookie is read, no form, no settings: a page that went well says Vercel's CDN may keep it a minute
  (`s-maxage`, one copy per address with its query; `src/lib/page-cache.ts`), and a visitor gets 60 pages a minute (`src/lib/guard.ts`: an
  in-memory limiter in the function, and the Firewall rule below as the global limit).
  Text on screen is neutral bokmål: no «du», no first person, not the owner's name.
- **Shared with the other Astro apps** (`packages/web`, `@lmfaole/web`): the Astro config (the Vercel adapter), database reading (`@lmfaole/web/db`),
  `secure`, the stylesheet, the tsconfig, the document and the 404 (`document.astro`/`not-found.astro`, with medier's brand and head through
  `attributes` and the slot `head`). What is medier's own (the stream, the old addresses, the page cache's headers, the rate limit, the CSP with
  analytics) stays in `src/lib/`.

## Vercel and Supabase

- **Supabase Postgres**, read only: the schemas `music`, `watching` and `gameplay` in the owner's Supabase project (migrations in
  `packages/db/{music,watching,gameplay}/migrations-pg`, row-level security deny-all; the server reads through `SUPABASE_DB_URL`, which never reaches a browser). The site never migrates or writes them.
- **Settings** (`src/lib/settings.ts`, the one list): `SUPABASE_DB_URL` (server-side only) and the public
  `CF_BEACON_TOKEN`, as environment variables of the Vercel project. Unset, the stream is empty and there is no beacon — never an error page.
- **Headers:** the server's answers carry the security headers from the middleware (`src/lib/guard.ts`); the built files carry the same from
  `vercel.json` (`/medier` and `/medier/(.*)`, plus the service worker's, manifest's and icons' cache rules). A test holds the two to each other.
- **The page cache** is the `Cache-Control` header alone (`public, max-age=0, s-maxage=60, stale-while-revalidate=60` on a page that went well):
  Vercel's CDN is the edge copy, one per address with its query. There is no `caches.default` to keep in step.
- **The rate limit** was Workers' `ratelimits` binding (60 pages a minute for an address, counted at the edge). Vercel has no such binding in
  code, so it is two layers: the in-memory limiter in `src/lib/guard.ts` (exact for one warm function instance, best-effort across instances),
  and — set at cutover, dashboard configuration — a Vercel Firewall rate-limiting rule on the project: path starts with `/medier`, 60 requests
  per minute per IP, action deny. The CDN cache does most of the work: a cached page reads no database.
- **Web Analytics** (`CF_BEACON_TOKEN`, empty until set; the token is public, it is in every page). The layout draws the design system's
  `WebAnalytics` on the server, as a plain script tag; nothing without a token, or on the page made ahead of time (`/offline/`). The
  Content-Security-Policy (`src/lib/guard.ts`) allows scripts only from the site and the beacon, and connections only to the site and where the beacon
  reports (`WEB_ANALYTICS_CSP`); pictures are not limited (they are the Cover Art Archive's, Letterboxd's and Steam's own).
- **Not used, on purpose:** no Vercel KV/Blob/Edge Config, no cron of its own (the activity job fills the schemas), no image optimisation
  (a row draws a picture at 40 pixels, and the sources' own sizes are small enough).

## Installed app (PWA)

The site installs on a phone or a computer and opens without the browser around it. `public/manifest.webmanifest` is the identity (`id`, `start_url` and
scope `/medier/`, never changed once installed; the brand's amber as `theme_color`, the dark page as `background_color`, `any` and `maskable` icons at 192
and 512), and `public/sw.js` the service worker: a page from the network first, with the last copy of each page (the forty last, kept by address with the
query, so a month and a kind are each a copy) when there is no network, then the stream's front page, then `/medier/offline/`; the built files and icons
from the cache. It is registered at `/medier/sw.js` with the scope `/medier/`, touches nothing outside it, and of the origin's caches only ever deletes its
own (`medier-…`). Nothing from another site is kept, a redirect or an error is never kept as a page, and a new version waits until the app is closed (no
`skipWaiting`) and then deletes the old caches: change `VERSION` in `sw.js` to make one (v8: the pages of before the stream). `ConnectionBanner` says so
when the device is offline. `InstallOffer` (`src/components/install-offer.tsx`) offers to install once, in the design system's `seen` cookie under
`/medier/`, read only in the browser. `src/pwa.test.ts` pins the manifest and runs the worker against a cache and a network of its own.

## Brand

Medier is one of the lmfaole family (design system, «Foundations / Brand», and the skill `designsystem-brand`), endorsed: «Medier · lmfaole». Its hue is
**amber** (`data-brand="amber"` on `<html>`, in `src/layouts/page.astro` and `src/pages/404.astro`) and its glyph **`play`**; the hue is only where the
design system's components put it (the current filter, the focus ring). Never in the content or around a cover. The icons (`public/favicon.svg`,
`public/favicon.png`, `public/apple-touch-icon.png`, `public/icons/amber/`) are drawn by `npm run icons` (`designsystem-app-icons --hue amber --glyph play
--out public/icons/amber`). `theme-color` is the amber of each scheme (`#9c640d` light, `#c6811c` dark), the manifest's `theme_color` the light one.
Motion and haptics are the design system's, nothing of our own: a change of page is the browser's own view transition (`transitionAttributes()`), and
`listenForHaptics()` runs once in the layout. Under reduced motion everything stands still.

- **Purpose:** show what has been listened to, watched and played, and find the way to it on the service that has it.
- **Personality:** warm, not cute; curious, not nosy; quiet, not cold.
- **Voice:** plain bokmål, neutral (no «du», no «jeg», not the owner's name), short sentences, no exclamation marks.
- **Do:** let the cover lead; link out rather than copy. **Don't:** tint covers or a source's logo amber; write a brand colour of our own.

## Set up once (cutover)

Production still answers from Cloudflare until each step here is verified; the route moves last, never before.

1. **Supabase.** Apply `packages/db/{music,watching,gameplay}/migrations-pg/*.sql` to the project (SQL editor, in filename order per schema),
   then import the D1 dumps with `scripts/import-d1-postgres.ts` (its header says how; `packages/db/README.md` has the whole sequence) and check
   the row counts against D1.
2. **Vercel.** A project for this app (root directory `apps/medier`), with `SUPABASE_DB_URL` and `CF_BEACON_TOKEN` as
   environment variables (Production; Preview too where a preview should show data). Deploy a preview and check the stream shows the same month
   as production, the old addresses still 301, and `/medier/sw.js`, the manifest and the icons carry their headers.
3. **The Firewall rule** (dashboard only, no code configuration; Hobby includes custom rules): Vercel project `lmfaole-medier` →
   Firewall → Custom Rules → Add Rule: If Request Path starts with `/medier`, then Rate Limit 60 requests per 60 seconds per IP,
   action Deny (429) when exceeded; name it `medier rate limit`, publish. Verify Deployment Protection stays Standard
   (Settings → Deployment Protection) so previews require Vercel Authentication. The global half of the rate limit, above.
4. **The address.** Astro's `base` is `/medier` (`astro.config.ts`); everything of the site is under `/medier/` (its pages, the built files, the
   one cookie `seen`, the service worker and the manifest) on the origin it shares with the other apps. Point `lmfaole.party/medier*` at the
   Vercel project only when 1–3 check out, and keep the Cloudflare Worker until the new route has served a few days.

## Work on it

```sh
npm install                      # at the repository's root
npm test && npm run typecheck    # the stream's, the queries' (against a fake Database) and the old addresses' tests, and the types
npm run dev                      # http://localhost:4321/medier/ (no database env: every month is empty)
npm run build && npm run preview # the built site as Vercel serves it, as far as Astro can show it locally
npm run skills                   # the design system's skills, after a change to them
```

With `SUPABASE_DB_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the environment (`.env.local`, gitignored), `dev` and `preview` read the real schemas;
without them every month is empty, which is also what a visitor sees if the database cannot answer.
