# forside

Forsiden på [lmfaole.party](https://lmfaole.party): navn, rolle, én setning, noen lenker (CV, GitHub, LinkedIn, e-post) og hva jeg har gjort på GitHub
det siste året, [`/ordliste`](https://lmfaole.party/ordliste), navnene som går igjen i tekstene mine og hvor de hører hjemme, og
[`/kilder`](https://lmfaole.party/kilder), som viser hvor dataene på [`/medier/`](https://lmfaole.party/medier/) kommer fra og når de hentes neste gang.

- Astro på Vercel, i sitt eget prosjekt (rotkatalog `apps/forside`). Ved cutover eier dette prosjektet `lmfaole.party/*`, og de andre appene
  nås gjennom rewrites i `vercel.json`, som proxyer `/cv`, `/jobb`, `/design`, `/festivaler`, `/medier`, `/presentasjoner` og `/inventory`
  (og alt under dem) til hvert sitt Vercel-prosjekt. Destinasjonene der er plassholdere (`PLACEHOLDER-<app>.vercel.app`, ikke ekte adresser)
  til prosjektene finnes; da byttes hver plassholder med prosjektets ekte adresse, og først da flyttes DNS. Merk: sikkerhetshodene i
  `vercel.json` gjelder `/(.*)` og treffer også proxyede svar, så før cutover må de avgrenses fra søsterstiene (eller slås sammen med deres
  egne), ellers gjelder to CSP-er samtidig for for eksempel `/inventory`.
- `/kilder` bygges på forhånd. `/` og `/ordliste` lages når de blir spurt etter, fordi de leses fra Supabase (se Data), og svaret sier
  `s-maxage=300` (`src/middleware.ts`, med `pageCache` fra `@lmfaole/web/middleware`), så en delt cache holder dem i fem minutter. Appen svarer også på gamle adresser
  (`src/lib/moved-paths.ts`, 301 til `/medier/…`, og `/start` til `/jobb/`) og 404.
- Ingen informasjonskapsler og ingen service worker, så siden rører aldri de andre appenes.
- Sikkerhetshodene står i `@lmfaole/web/headers` (svarene som lages) og `vercel.json` (de bygde filene, `/(.*)`). En test (`src/headers.test.ts`) passer på at de er like.
- Astro-oppsettet (Vercel-adapteren), middlewarens sidecache, databaselesingen, dokumentet, 404-siden, stilarket og tsconfig er felles for Astro-appene, i `packages/web` (`@lmfaole/web`).
- `/kilder` leser `src/lib/sources.ts`. Tidene er cron-uttrykkene i `workers/scheduler/src/jobs.ts`, som er i UTC, og vises i norsk tid.

## Data

Navnet, rollen og GitHub-delen på forsiden og ordlisten leses fra `site`-skjemaet i Supabase Postgres, gjennom `@lmfaole/web/db`
(`readOr({ schema: 'site', … })` i `src/lib/runtime.ts`; tilkoblingen er `SUPABASE_DB_URL` i miljøet på Vercel), den samme CV-en som
`apps/cv` viser. Appen bare leser, med én batch `SELECT`-er, og migrerer aldri basen. Migrasjonen er `packages/db/site/migrations-pg/`;
dataene flyttes fra D1 med `scripts/import-site.ts` (se `packages/db/README.md`).

- Navnet er `cv_person.navn`. Rollen er tittelen på den nyeste stillingen som ikke er avsluttet (`cv_position.til` er tom), og arbeidsgiveren
  (`cv_employer.navn`): «Senior frontend-utvikler hos Fremtind». Radene gjøres om i `src/lib/stored.ts`, og testen (`stored.test.ts`) holder
  mappingen og spørringenes Postgres-form.
- GitHub-delen er bidragene det siste året (summen av `github_days.contributions`) og pull requestene som er flettet det siste året (`github_items`
  med `kind = 'pr'`, `merged = 1` og `closed_at`), med de fem siste (`repo`, `number`, `title`). Katalogen skriver tabellene hver sjette time
  (`github_days` bare med token). Et tall som er 0 vises ikke, og uten noe av det vises
  ikke delen. `github_repos` og `github_project_commits` brukes ikke her.
- Ordlisten er `glossary_term` (`term`, `url`, bare `http(s)`), sortert på navn. Er den tom, er `/ordliste` 404
  og forsiden lenker ikke dit.
- Det basen ikke har (tabellene mangler, de er tomme, eller databasen feiler), er sidens egne ord i `src/lib/profile.ts` (`src/lib/runtime.ts`), så siden ser ut
  som før, uten GitHub-delen og lenken til ordlisten. Setningen om jobben, de andre lenkene og `/kilder` står i koden.

Lokalt uten `SUPABASE_DB_URL` viser siden ordene i `profile.ts` og `/ordliste` er 404. Med `SUPABASE_DB_URL` satt (samme variabel som på
Vercel) leser den `site`-skjemaet.

## Utvikle

```sh
npm run dev          # astro dev
npm test             # node --test
npm run typecheck
npm run build
npm run preview      # bygger og kjører den bygde appen lokalt (astro preview)
```

Deploy skjer fra Vercel-prosjektet ved push til `main` (eller `npm run deploy` med Vercel CLI). Cutover: prosjektene opprettes, migrasjonen og
importen kjøres (se `packages/db/README.md`), plassholderne i `vercel.json` byttes med ekte adresser, sikkerhetshodene avgrenses fra
søsterstiene, og først da flyttes DNS til dette prosjektet.

## Profilbildet

`public/profilbilde.jpg` er originalen (og bildet i lenkeforhåndsvisningen). `favicon.ico` og `apple-touch-icon.png` lages av den med ImageMagick:

```sh
magick profilbilde.jpg -strip -resize 16x16 -colors 32 f16.png
magick profilbilde.jpg -strip -resize 32x32 -colors 64 f32.png
magick profilbilde.jpg -strip -resize 48x48 -colors 128 f48.png
magick f48.png f32.png f16.png favicon.ico && rm f16.png f32.png f48.png
magick profilbilde.jpg -strip -resize 180x180 -colors 256 apple-touch-icon.png
```
