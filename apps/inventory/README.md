# Personal Inventory

Private, dashboard-first ambient app: accounts, subscriptions, games,
streaming and competitions in one overview, with background sync and
classification in Supabase. Manual review exists only for exceptions.

- **Stack:** React 19, TypeScript, Vite, Tailwind v4, shadcn/ui on Base UI,
  Geist visual language; Supabase (Postgres/Auth/Edge Functions/pg_cron);
  Vercel. Moved here from the `personal-inventory` repository 2026-12-26;
  that repository stays until the cutover below is verified.
- **Production (until cutover):** https://inventory.lmfaole.party
- **Address after cutover:** https://lmfaole.party/inventory (Vite `base`
  `/inventory/`, rewrites and headers in `vercel.json`)
- **Agents:** start with [AGENTS.md](AGENTS.md) — single source of truth.
  Machine index: [llms.txt](llms.txt). Tool setup:
  [docs/AI-AGENTS.md](docs/AI-AGENTS.md).

## Develop

```sh
cp .env.example .env.local   # Supabase URL + publishable key only
npm install                  # at the repository root: one lockfile
npm run dev -w apps/inventory
npm test -w apps/inventory   # the app's own convention checks
npm run typecheck -w apps/inventory
npm run build -w apps/inventory
npm run test:e2e -w apps/inventory  # Playwright + axe, Supabase mocked
```

Node 24 (the repository's `.node-version`). Never put secret/service-role keys in frontend env
vars; the browser uses only the publishable key and allowlisted RPCs.
Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Cutover (not done yet)

The app still runs at inventory.lmfaole.party from the old repository.
Moving the address to lmfaole.party/inventory needs, in order:

1. Supabase Auth (dashboard, project `personal-inventory`): add
   `https://lmfaole.party/inventory/` to the redirect URLs; keep the old
   site URL and redirects until the new address is verified, then make
   `https://lmfaole.party/inventory/` the site URL.
2. Vercel: a project for this repository (root directory = repository
   root, so the workspace build in `vercel.json` works) with
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` set, and
   lmfaole.party routed so `/inventory*` reaches it (the rest of the
   domain moves app by app; see the root README's migration plan).
3. Verify login (magic link, Google, GitHub) and the three routes at the
   new address, then retire the old Vercel project and archive the
   `personal-inventory` repository.
