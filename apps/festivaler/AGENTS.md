# AGENTS.md

Festivaloversikten på <https://lmfaole.party/festivaler/>, Astro on Cloudflare Workers. Read `README.md` first.

- UI follows the design system's skills in `.claude/skills/` (`npm run skills`, checked in CI): components and tokens only, no `className`, `style` or
  stylesheet of our own, Norwegian bokmål on screen.
- The Worker is named `festivaler` and has only the routes `lmfaole.party/festivaler` and `lmfaole.party/festivaler/*`: no custom domain.
- Everything is under Astro's base `/festivaler/`; use `import.meta.env.BASE_URL`, never a hard-coded root path. No cookies and no service worker.
- The source of truth is the separate Supabase project `wildflower-atlas` (`bmttpdzzpevfohlvyqoa`). The schema, RLS policies, seed data and public view are versioned in `supabase/migrations/`.
- `scripts/sync-data.mjs` reads only the public, RLS-protected `festival_catalogue` view with the publishable key, then writes `src/data/festivals.json`.
  The Worker renders the page from that bundled snapshot: never fetch Supabase at request time and never put the key in browser code. A publishable key is not a service-role secret.
- Dates and prices are source-backed. `confirmed` means the organizer or ticketing page states the date; `reported` means an external listing reports it and the organizer has not confirmed it in the checked source.
  Price statuses distinguish verified, reported, not announced, unknown and free. Never fill an unknown amount with an estimate.
- No service-role key, database password, or write-capable credential may be committed or exposed to the app.
- What every app shares is `@lmfaole/web` (`packages/web`): Astro config, document, 404, security headers, middleware and tsconfig. Change shared behaviour there, not here.
- Security headers: `@lmfaole/web/headers` and `public/_headers` say the same (`src/headers.test.ts` checks it).
- Check before saying done: `npm test`, `npm run typecheck`, `npm run build`, and `npm run preview`.

## Git: work on main

- Everything is committed straight to `main` and pushed. Never `--force`.
- The design system is the workspace `packages/designsystem`; after a change to its skills, `npm run skills` brings them in step.
