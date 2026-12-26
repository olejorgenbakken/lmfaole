# jobb

Det jeg har gjort på GitHub, på [lmfaole.party/jobb](https://lmfaole.party/jobb/): pull requests og issues jeg har åpnet, ett år om gangen, nyeste
først. Hver rad lenker ut til saken på GitHub; appen har ingen sider om enkeltsaker.

- Astro på Vercel, i sitt eget prosjekt (rotkatalog `apps/jobb`). Ved cutover eier `forside` `lmfaole.party/*` og proxyer `/jobb` og `/jobb/*`
  hit med rewrites i `apps/forside/vercel.json`; destinasjonen der er en plassholder (`PLACEHOLDER-jobb.vercel.app`) til prosjektet finnes og
  den ekte adressen settes inn. Alt ligger under Astros `base` `/jobb`.
- Én side, `/jobb/`, laget når den blir spurt etter, fordi den leses fra Supabase (se Data). Svaret sier `s-maxage=300` (`src/middleware.ts`,
  `pageCache` med `byQuery`), så en delt cache holder det i fem minutter, én kopi per år. Alt annet er 404.
- Oppsettet appene deler (Astro-konfigurasjonen med Vercel-adapteren, sidecachen, databaselesingen, dokumentet og 404-siden, sikkerhetshodene, tsconfig) kommer fra `@lmfaole/web`
  (`packages/web`).
- Ingen informasjonskapsler, ingen service worker, ingen cron og ingen utgående kall: appen spør aldri GitHub selv.
- Sikkerhetshodene står i `@lmfaole/web/headers` (svarene som lages) og `vercel.json` (de bygde filene, `/jobb` og `/jobb/*`). En test passer på at de er like.

## Året

- `/jobb/` er inneværende år, `/jobb/?for=2024` et annet. Året regnes i norsk tid. Året er dataens egen gruppe: `workers/catalog` frisker opp ett år
  per kjøring, fra `GITHUB_FIRST_YEAR` (2018).
- Nederst lenker «Nyere» og «Eldre» (`Pager`) til årene ved siden av, fra inneværende år tilbake til 2018 (`FIRST_YEAR` i `src/lib/stream.ts`, som
  må holdes lik `GITHUB_FIRST_YEAR` i katalogen).
- Et år før 2018, etter inneværende år eller noe som ikke er et år (`?for=abc`) er 404, aldri en tom side. Inneværende år har bare adressen uten
  `?for`, i lenkene og i lenkeforhåndsvisningen.
- Et år uten noe er «Ingen bidrag ennå» (`EmptyState reason="nothing-yet"`).

## Data

Sakene leses fra `site`-skjemaet i Supabase Postgres, gjennom `@lmfaole/web/db` (`readOr({ schema: 'site', … })` i `src/lib/runtime.ts`;
tilkoblingen er `SUPABASE_DB_URL` i miljøet på Vercel), tabellen `github_items` som katalogen skriver hver sjette time. Appen bare leser, med
én `SELECT`, og migrerer aldri basen. Migrasjonen er `packages/db/site/migrations-pg/`; dataene flyttes fra D1 med
`scripts/import-site.ts` (se `packages/db/README.md`).

- `src/lib/stored.ts`: årets saker etter `created_at`, nyeste først, én rad per sak (`id` er GitHubs egen), høyst 1 000. Kolonnene som leses er
  navngitt én for én. `repo` holdes til samme mønster som i `apps/forside` før den blir en adresse (`https://github.com/<repo>/pull|issues/<number>`);
  en rad som ikke kan bli en adresse, vises ikke. Testen holder mappingen og spørringens Postgres-form.
- `src/lib/stream.ts`: radene til designsystemets `Timeline`. Hver sak er én rad, på tidspunktet den ble åpnet; hva som ble av den (åpen, flettet,
  lukket) er merket, ikonet og fargen på raden, ikke en egen rad. Saker i samme repo deler gruppe (`repo:<repo>`), så en dag med mange av dem
  foldes bak «Vis 4 bidrag til».
- `src/lib/runtime.ts`: serverens ende. Kan ikke databasen svare (ingen tilkobling, tabellen finnes ikke ennå, en feil), har året ingen saker, og feilen
  logges.

Lokalt uten `SUPABASE_DB_URL` er årene tomme; med den satt (samme variabel som på Vercel) leser appen `site`-skjemaet.

## Utvikling

```sh
npm install          # i roten av repoet
npm run dev          # astro dev (uten SUPABASE_DB_URL: tomme år)
npm test             # node --test
npm run typecheck
npm run build
npm run preview      # bygger og kjører den bygde appen lokalt (astro preview)
```

Deploy skjer fra Vercel-prosjektet ved push til `main` (eller `npm run deploy` med Vercel CLI). Cutover: prosjektet opprettes, migrasjonen og
importen kjøres (se `packages/db/README.md`), og plassholderen i `apps/forside/vercel.json` byttes med prosjektets ekte adresse før DNS/ruter flyttes.
