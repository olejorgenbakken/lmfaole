# AGENTS.md

Jobb at <https://lmfaole.party/jobb/>, Astro on Vercel: a year of the pull requests and issues the owner opened on GitHub, each row a link
out. Read `README.md` first.

- UI follows the design system's skills in `.claude/skills/` (`npm run skills`, checked in CI): components and tokens only, no `className`, `style` or
  stylesheet of our own, Norwegian bokmål on screen.
- Its own Vercel project; `apps/forside`'s rewrites proxy `lmfaole.party/jobb` and `lmfaole.party/jobb/*` to it at cutover (the destination in
  `apps/forside/vercel.json` is a placeholder until the project exists): never a custom domain.
- Everything of the site is under the base `/jobb/` (`import.meta.env.BASE_URL`, never a hard-coded `/…`), on an origin shared with other apps: no cookies,
  no service worker.
- One page, a timeline and links out. No page for a pull request, an issue or a repository, no charts or counts beyond the year's, no cron and no
  outbound call: what is missing on a row is a link to GitHub.
- The data is `github_items` in the `site` schema in Supabase Postgres, which the catalog keeps: read only (`SELECT`, never a write or a
  migration) through `@lmfaole/web/db` (`readOr({ schema: 'site', … })`), columns named one by one in `src/lib/stored.ts`, mapped by pure
  functions; the test holds the mapping and the query's Postgres shape. A `repo` is held to the `REPO` pattern before it goes into a URL.
  Where the database has nothing or fails, a year is empty (`src/lib/runtime.ts`), never an
  error page.
- The window is a year in the address (`?for=2024`, this year without it), in Oslo time, from `FIRST_YEAR` (2018, the same as `GITHUB_FIRST_YEAR`
  in the catalog: change both) to this year; anything else is the 404. No «side 2», no loading more.
- What every app shares is `@lmfaole/web` (`packages/web`): the Astro config, the document and the 404, the security headers, the middleware, the page
  cache (`s-maxage`), database reading, the tsconfig. Change it there, for every app, not here; what is this app's own stays here.
- Security headers: `@lmfaole/web/headers` (the drawn answers) and `vercel.json` (the built files, `/jobb` and `/jobb/*`) say the same (`src/headers.test.ts` checks it).
- Check before saying done: `npm test`, `npm run typecheck`, `npm run build`, and `npm run preview` to see the built app as it runs (phone width too).

## Git: work on main

- Everything is committed straight to `main` and pushed. Before a push, the checks above pass. Never `--force`.
- The design system is the workspace `packages/designsystem` of this repository (`"@lmfaole/designsystem": "*"`); after a change to its skills, `npm run skills` brings them in step.
