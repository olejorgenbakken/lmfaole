# cv

CV-en på [lmfaole.party/cv/](https://lmfaole.party/cv/): erfaring med prosjektene under rollene de ble gjort i (med siste commit på GitHub), utdanning
og lenker. Den samme CV-en som data ligger på [`/cv/api/cv.json`](https://lmfaole.party/cv/api/cv.json).

- Astro på Vercel, i sitt eget prosjekt (rotkatalog `apps/cv`). Ved cutover eier `forside` `lmfaole.party/*` og proxyer `/cv` og `/cv/*` hit
  med rewrites i `apps/forside/vercel.json`; destinasjonen der er en plassholder (`PLACEHOLDER-cv.vercel.app`) til prosjektet finnes og den
  ekte adressen settes inn. Ingen custom domain: `jobb.lmfaole.party` er borte og skal ikke tilbake.
- Alt under Astros `base` `/cv`. `/cv` sendes videre til `/cv/`.
- Siden og JSON-en lages når de blir spurt etter, fra Supabase (se Data), og svaret sier `s-maxage=300` (`src/middleware.ts`, med `pageCache`
  fra `@lmfaole/web/middleware`), så en delt cache holder dem i fem minutter. Appen svarer også på resten (404).
- Ingen informasjonskapsler og ingen service worker.
- Sikkerhetshodene står i `@lmfaole/web/headers` (svarene som lages) og `vercel.json` (de bygde filene, `/cv` og `/cv/*`). En test (`src/headers.test.ts`) passer på at de er like.
- Astro-oppsettet (Vercel-adapteren), middlewarens sidecache, databaselesingen, dokumentet, 404-siden, stilarket og tsconfig er felles for Astro-appene, i `packages/web` (`@lmfaole/web`).

## Data

CV-en leses fra `site`-skjemaet i Supabase Postgres, gjennom `@lmfaole/web/db` (`readOr({ schema: 'site', … })` i `src/lib/runtime.ts`;
tilkoblingen er `SUPABASE_DB_URL` i miljøet på Vercel). Appen bare leser, med én batch `SELECT`-er, og migrerer aldri basen. Migrasjonen er
`packages/db/site/migrations-pg/`; dataene flyttes fra D1 med `scripts/import-site.ts` (se `packages/db/README.md`).

- `cv_person`, `cv_employer`, `cv_position`, `cv_education`, `cv_project` og `cv_link` kom fra den gamle monorepoens `data-dump/cv` (via D1).
  Siste commit i prosjektenes offentlige repoer er `github_project_commits`, som katalogen holder oppdatert.
- `src/lib/stored.ts` gjør radene om til samme form som før (`src/lib/cv.ts`), som den gamle lasteren (`apps/work/web/src/server/cv.ts` i monorepoens historikk) gjorde.
  Kolonnene leses ved navn, så kilde og tidspunkt for personen sendes aldri ut. Grunnskolen er ikke med. Arbeidsgiverne sorteres etter nyeste rolle.
  Testen (`stored.test.ts`) holder radmappingen og spørringenes Postgres-form (plassholdere, `ILIKE`, `NULLS LAST`, bigint-cast).
- Så lenge basen ikke har noen CV (ingen person eller ingen arbeidsgiver med rolle), tabellene mangler, eller databasen feiler, viser siden og JSON-en
  `src/data/cv.json` (`src/lib/runtime.ts`). Det er det samme øyeblikksbildet som før, laget fra `data-dump/cv` og `data-dump/github`, uten noe privat
  (ingen e-post, penger, helse eller bosted). Filen kan slettes når Supabase har dataene.

## Utvikle

```sh
npm run dev          # astro dev, på http://localhost:4321/cv/
npm test             # node --test
npm run typecheck
npm run build
npm run preview      # bygger og kjører den bygde appen lokalt (astro preview)
```

Lokalt uten `SUPABASE_DB_URL` viser siden `src/data/cv.json`. Med `SUPABASE_DB_URL` satt (samme variabel som på Vercel) leser den `site`-skjemaet.

Deploy skjer fra Vercel-prosjektet ved push til `main` (eller `npm run deploy` med Vercel CLI). Cutover: prosjektet opprettes, migrasjonen og
importen kjøres (se `packages/db/README.md`), og plassholderen i `apps/forside/vercel.json` byttes med prosjektets ekte adresse før DNS/ruter flyttes.
