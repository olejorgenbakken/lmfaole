# AGENTS.md

The front page of <https://lmfaole.party/> (`/`, `/ordliste` and `/kilder`), Astro on Vercel. Read `README.md` first.

- UI follows the design system's skills in `.claude/skills/` (`npm run skills`, checked in CI): components and tokens only, no `className`, `style` or
  stylesheet of our own, Norwegian bokmål on screen.
- This project owns `lmfaole.party/*` at cutover, an origin shared with the other apps (`/medier/`, `/cv/`, `/jobb/`, `/design/`, …): their
  paths are proxied to their own Vercel projects by the rewrites in `vercel.json` (placeholder destinations until those projects exist, see
  `README.md`), and nothing here reaches into them. No cookies, no service worker. An old address is a 301 in `src/lib/moved-paths.ts`
  (with its test), never a page.
- The front page's name and role (the CV's), its GitHub section (`github_days`, `github_items`) and `/ordliste` (`glossary_term`) come from the `site`
  schema in Supabase Postgres, read only (`SELECT`, never a migration or a write) in `src/lib/stored.ts` through `@lmfaole/web/db`
  (`readOr({ schema: 'site', … })`), mapped by pure functions; the test holds the mapping and the queries' Postgres shape. Where it has none, or fails, the name and role are `src/lib/profile.ts`'s (`src/lib/runtime.ts`), the GitHub section and the link to
  `/ordliste` are not drawn, and `/ordliste` is a 404.
- Security headers: `@lmfaole/web/headers` (the drawn answers, `src/middleware.ts`) and `vercel.json` (the built files, `/(.*)`) say the same (`src/headers.test.ts` checks it).
- The Astro config (the Vercel adapter), the middleware's page cache (`s-maxage`), database reading, the document, the 404 page, the stylesheet and the tsconfig are `packages/web` (`@lmfaole/web`),
  shared by every Astro app: a change there is made there, not here (its `AGENTS.md`).
- Check before saying done: `npm test`, `npm run typecheck`, `npm run build`, and `npm run preview` to see the built app as it runs.

## Git: work on main

- Everything is committed straight to `main` and pushed. Before a push, the checks above pass. Never `--force`.
- The design system is the workspace `packages/designsystem` of this repository (`"@lmfaole/designsystem": "*"`); after a change to its skills, `npm run skills` brings them in step.
