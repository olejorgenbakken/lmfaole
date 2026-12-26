# AGENTS.md

The CV at <https://lmfaole.party/cv/>, Astro on Vercel. Read `README.md` first.

- UI follows the design system's skills in `.claude/skills/` (`npm run skills`, checked in CI): components and tokens only, no `className`, `style` or
  stylesheet of our own, Norwegian bokmål on screen.
- Its own Vercel project; `apps/forside`'s rewrites proxy `lmfaole.party/cv` and `lmfaole.party/cv/*` to it at cutover (the destination in
  `apps/forside/vercel.json` is a placeholder until the project exists): never a custom domain (`jobb.lmfaole.party` is gone).
- Everything of the site is under the base `/cv/` (`import.meta.env.BASE_URL`, never a hard-coded `/…`), on an origin shared with other apps
  (`/`, `/medier/`, `/jobb/`, `/design/`): no cookies, no service worker.
- Data is the `site` schema in Supabase Postgres, read only (`SELECT`, never a migration or a write) in `src/lib/stored.ts` through
  `@lmfaole/web/db` (`readOr({ schema: 'site', … })` in `src/lib/runtime.ts`), mapped by pure functions; the test holds the mapping and the
  queries' Postgres shape. While it has no CV, or fails, the page and the JSON are the snapshot `src/data/cv.json`.
  Public CV material only: never an e-mail address, money, health or a home address.
- Security headers: `@lmfaole/web/headers` (the drawn answers, `src/middleware.ts`) and `vercel.json` (the built files, `/cv` and `/cv/*`) say the same (`src/headers.test.ts` checks it).
- The Astro config (the Vercel adapter), the middleware's page cache (`s-maxage`), database reading, the document, the 404 page, the stylesheet and the tsconfig are `packages/web` (`@lmfaole/web`),
  shared by every Astro app: a change there is made there, not here (its `AGENTS.md`).
- Check before saying done: `npm test`, `npm run typecheck`, `npm run build`, and `npm run preview` to see the built app as it runs.

## Git: work on main

- Everything is committed straight to `main` and pushed. Before a push, the checks above pass. Never `--force`.
- The design system is the workspace `packages/designsystem` of this repository (`"@lmfaole/designsystem": "*"`); after a change to its skills, `npm run skills` brings them in step.
