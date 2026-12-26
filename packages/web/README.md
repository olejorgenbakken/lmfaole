# @lmfaole/web

What every Astro app on lmfaole.party shares: the Astro config, the security headers, the CDN page cache, reading Supabase, the document
(`<head>`) and the 404 page, the tsconfig and the stylesheet. **Shipped as source** (TypeScript and `.astro`, no build step), like
`packages/designsystem`, and used as a workspace (`"@lmfaole/web": "*"`) by `apps/cv`, `apps/forside`, `apps/medier` and
`apps/presentasjoner`.

## What is in it

| Import | What |
| --- | --- |
| `@lmfaole/web/config` | `appConfig({ base?, imageService?, trailingSlash?, build? })`: the whole `astro.config.ts` (Vercel adapter, React, Tailwind, `site`, no sessions, no analytics). `imageService` is `passthrough` (default) or `compile`, Astro's own at build time; `trailingSlash` is `always` (default) or `never`. `SITE`. |
| `@lmfaole/web/headers` | `SECURITY_HEADERS` and `secure(headers, rules?)`: the security headers of the function's answers. `vercelHeaders(source)` is the `vercel.json` entry for the built files; `headersFile`/`headersFileRules` are an unmoved app's `public/_headers`. |
| `@lmfaole/web/middleware` | `secured(answer, headers?)`: the middleware that gives every answer of the function the security headers (built pages have them from `vercel.json`). `pageCache({ cacheable, ttl?, keep?, everyPage?, marker?, uncached? })`: a page the same for every visitor, marked `s-maxage` for Vercel's CDN. `withHeaders`, the type `Answer`. |
| `@lmfaole/web/page-cache` | `PAGE_TTL` (300 s), `pageCacheControl(ttl)` (`public, max-age=0, s-maxage=…`), `cacheablePaths(paths)` (GET on those paths), `cacheableResponse` (200 without `no-store`/`private`/`Set-Cookie`), `cacheablePage` (the same, HTML only). |
| `@lmfaole/web/db` | Supabase Postgres (one schema per former D1 database): `database(schema)` (nothing where `SUPABASE_DB_URL` is unset), `readAll(db, queries)` (one batch, `?` placeholders numbered), `readOr({ schema, what, ask, fallback })` (the fallback where Supabase is unconfigured, a table is missing or a read fails), `optional(rows)`, `isMissingTable`, `num`, `str`, `env(name)`, the types `Row`, `Param`, `Query`, `Database`, `Statement`. `./d1` points here until every app imports `./db`. |
| `@lmfaole/web/testing` | For the apps' `node --test`: `testVercelHeaders(url, source)` (`vercel.json` says what `secure` does; `testHeadersFile` for an unmoved app), `migratedSqlite(migrations, migrated?)` and `sqliteD1(db)` (the real migration in `node:sqlite` behind the old D1 interface; `@lmfaole/worker/testing`'s, handed on). |
| `@lmfaole/web/conventions` | `ZONE`, `COMPATIBILITY_DATE`, `parseJsonc`, `allowedRoutes(base)` and `wranglerProblems(config, base)`: what an unmoved app's `wrangler.jsonc` must say. `@lmfaole/worker/conventions`, handed on; it goes with the last Worker. |
| `@lmfaole/web/document.astro` | The document around a page: `<head>` (title, description, canonical address, Open Graph, favicon, JSON-LD) and the design system's `PageLayout`. Props: `title`, `description?`, `url?`, `width?` (`reading`/`pane`), `image?` (`{ file, width, height }` in the app's `public/`), `appleTouchIcon?`, `jsonLd?`, `favicon?` (`false`: no `favicon.ico`), `attributes?` (more of `<html>`'s). Slots: the page, `head` (the end of `<head>`), `nav` (`PageLayout`'s menu). |
| `@lmfaole/web/not-found.astro` | The 404 page. Props: `app` (the name of the link back), `appleTouchIcon?`, `favicon?`, `attributes?`; slot `head`. |
| `@lmfaole/web/styles.css` | The stylesheet: the design system's theme. |
| `@lmfaole/web/env` | The types of `src/env.d.ts` (`/// <reference types="@lmfaole/web/env" />`): Astro's, and nothing of a platform's. |
| `@lmfaole/web/tsconfig.app.json` | The tsconfig an app extends: `strictest` and the repository's strictness (`@lmfaole/worker/tsconfig.base.json`), React JSX, its `src`, `astro.config.ts` and `.astro/types.d.ts`. |

## Use

```ts
// astro.config.ts
import { appConfig } from '@lmfaole/web/config'
export default appConfig({ base: '/cv' })
```

```ts
// src/middleware.ts: the page and /api/cv.json are kept by the CDN for five minutes, every answer has the security headers
import { pageCache, secured } from '@lmfaole/web/middleware'
import { cacheablePaths } from '@lmfaole/web/page-cache'

const base = import.meta.env.BASE_URL
export const onRequest = secured(pageCache({ cacheable: cacheablePaths([base, `${base}api/cv.json`]) }))
```

```ts
// src/headers.test.ts: vercel.json says what the function does
import { testVercelHeaders } from '@lmfaole/web/testing'
testVercelHeaders(new URL('../vercel.json', import.meta.url), '/cv/(.*)')
```

## A new app

```sh
npm run new-app -- <name> --description "What it is"   # at the root, then npm install
```

`scripts/new-app.ts` makes `apps/<name>` from all of the above (on `lmfaole.party/<name>`), with the design system's
skills, the workflow `.github/workflows/<name>.yml` and a row in the root README. The name is `[a-z][a-z0-9-]*` and free: no app, workflow,
Worker or route has it.

## Work on it

```sh
npm test             # node --test, including that every app keeps to the conventions (src/apps.test.ts)
npm run typecheck
```

CI is `.github/workflows/web.yml`.
