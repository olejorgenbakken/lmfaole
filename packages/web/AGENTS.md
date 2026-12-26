# AGENTS.md

`@lmfaole/web`: what every Astro app on lmfaole.party shares (`apps/cv`, `apps/forside`, `apps/medier`, `apps/presentasjoner`, and every app
`npm run new-app` makes). Read `README.md` first.

- **A change here is a change to every app.** Before saying done: `npm test` and `npm run typecheck` here, then in each app that uses it
  `npm test`, `npm run typecheck` and `npm run build`. A change to the headers, the page cache or the document is also checked with `npm run preview`
  in each app (status, `Cache-Control` and the security headers of a few pages, before and after).
- Only what is the same in every app goes here; what one app does differently is an option, a prop or a slot when another app could use it, and stays in
  the app otherwise (forside's canonical address, medier's analytics and rate limit). Never a branch on an app's name.
- Shipped as source (TypeScript and `.astro`, no build), like `packages/designsystem`; imports keep their `.ts` ending, so node runs the tests and the
  scripts without a build. Dependencies are the apps' own, at the same versions (`src/apps.test.ts` checks it); never a version younger than seven days.
- `src/headers.ts` is the one source of the security headers: each moved app's `vercel.json` says the same for its base, and its `src/headers.test.ts`
  (`testVercelHeaders`) checks it; an app not yet moved says it in `public/_headers` (`testHeadersFile`). A new header goes into `SECURITY_HEADERS`
  and every app's `vercel.json` (or `public/_headers`) in the same commit.
- Where an app runs is checked for every app by `src/apps.test.ts`: a moved app has a `vercel.json` (the Astro framework, the security headers
  and the base rewrite) and no `wrangler.jsonc`; an app not yet moved keeps its Worker's conventions (`packages/worker/src/conventions.ts`,
  handed on by `src/conventions.ts`) until it moves, and that half of the test goes with the last one.
- Code comments in English and say why; anything on screen (`not-found.astro`) is Norwegian bokmål and built from the design system's components.
- Data is read through `src/db.ts` (`@lmfaole/web/db`): Supabase Postgres, one schema per former D1 database, `SUPABASE_DB_URL` from the
  environment (`.env.example` at the root; never a value in the repository). `./d1` still points at it until every app imports `./db`.
- CI: `.github/workflows/web.yml`. The apps' own workflows run on a change here too (`packages/web/**` in their paths), except `medier.yml`.

## Git: work on main

- Everything is committed straight to `main` and pushed. Before a push, the checks above pass. Never `--force`.
