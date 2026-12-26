# AGENTS.md

The design system's documentation at <https://lmfaole.party/design/>, Astro on Vercel. Read `README.md` first.

- UI follows the design system's skills in `.claude/skills/` (`npm run skills`, checked in CI): components and tokens only, no `className`, `style` or
  stylesheet of our own, in a page or in a guide's MDX.
- **The one app in English.** The guides are written for whoever builds with the design system, so the prose is English and every page is
  `Document lang="en"`; the components' own words stay Norwegian («Prøv igjen», «Lukk»), as they are in every app. Nothing is translated.
- A guide is `src/content/guides/<section>/<slug>.mdx` (frontmatter `title`, `summary`, `icon`) and its place in `src/lib/guides.ts`, in one
  commit (`guides.test.ts`). It starts at `##`, is drawn by `PROSE`, and shows a component by importing it from `@lmfaole/designsystem`.
  A prop takes data, never JSX (`items={[<>…</>]}`): MDX makes that an Astro element, which React cannot draw, and the prerender
  fails. Children are fine.
- **The menu is a `SideNav`, not a `NavBar`**: the portal has more pages than places, so every guide is in the tree, by section, on every page.
  A guide's `h2`s are its contents (`PageContents`, so a guide is `Document width="pane"`), and its foot leads to the guides before and after
  it in its section (`Pager`). All three come from `src/lib/guides.ts`, so a guide placed there is in the menu and in the sequence.
- **A component's page is computed, never written.** It comes from the design system's catalogue and stories (`src/integrations/catalogue.ts`
  reads them in Node at build time and hands the pages virtual modules; the prerender runs in the function's runtime, which has no file system
  and no TypeScript). What a page says is changed where it comes from: a prop's JSDoc, a story's `docs.description`, a story's `render`.
  Which components are patterns is `patternReason` in `src/lib/catalogue.ts`; `catalogue.test.ts` holds the list.
- The menu has the components as their groups (links to `components/#<group>`), not as their hundred pages, and the patterns after the
  pattern guides.
- A guide links to another page relatively (`../../components/`); `catalogue.test.ts` checks that every such link reaches a page.
- The Vercel project serves `lmfaole.party/design` and `lmfaole.party/design/*` only (`vercel.json`): never a custom domain of its own.
- Everything of the site is under the base `/design/` (`import.meta.env.BASE_URL`, never a hard-coded `/…`), on an origin shared with other apps: no cookies,
  no service worker.
- What every app shares is `@lmfaole/web` (`packages/web`): the Astro config, the document and the 404, the security headers, the middleware, the tsconfig.
  Change it there, for every app, not here; what is this app's own stays here.
- Security headers: `@lmfaole/web/headers` and `vercel.json` say the same (`src/headers.test.ts` checks it).
- Check before saying done: `npm test`, `npm run typecheck`, `npm run build`, and `npm run preview` to see it as it runs.

## Git: work on main

- Everything is committed straight to `main` and pushed. Before a push, the checks above pass. Never `--force`.
- The design system is the workspace `packages/designsystem` of this repository (`"@lmfaole/designsystem": "*"`); after a change to its skills, `npm run skills` brings them in step.
