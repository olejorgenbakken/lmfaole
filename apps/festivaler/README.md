# festivaler

En oversikt over natur- og utendørsfestivaler i Norge i 2027, med datoer, billettstatus, priser og kilder.

- Publisert på [lmfaole.party/festivaler](https://lmfaole.party/festivaler/), som Astro på Vercel (`vercel.json`), bare på `/festivaler` og `/festivaler/*`.
- Festivaldataene har én kilde til sannhet: Supabase-prosjektet [wildflower-atlas](https://supabase.com/dashboard/project/bmttpdzzpevfohlvyqoa), region Stockholm.
- `festivals` beskriver festivalen. `festival_editions` beskriver året, datoene, billettstatusen, prisene og kildene. `festival_catalogue` er den offentlige, skrivebeskyttede join-visningen.
- RLS er aktivert. `anon` og `authenticated` kan bare lese; ingen offentlig rolle kan skrive.
- `scripts/sync-data.mjs` henter katalogvisningen med Supabase publishable key og skriver `src/data/festivals.json`. Astro server-renderer siden fra dette øyeblikksbildet. Funksjonen gjør ingen kall til Supabase når en besøkende åpner siden.
- Endringer i Supabase vises etter neste bygg. Kjør workflowen `festivaler` manuelt med `workflow_dispatch` for å synkronisere og publisere oppdatert katalog uten å endre kode.
- Nøkkelen i synkroniseringsskriptet er en publishable key, laget for offentlig bruk. Ikke legg til service-role key eller databasepassord.

Prisstatus:
- `verified`: pris funnet i arrangørens eller billettleverandørens side.
- `reported`: pris funnet i en ekstern oversikt; kontroller den hos arrangøren før kjøp.
- `not_announced`: arrangøren har ikke publisert pris.
- `unknown`: ingen pålitelig pris funnet.
- `free`: gratis adgang.

Datoer med status `reported` er foreløpige og må bekreftes hos arrangøren. Pris kan endres, og camping, reise og overnatting er ikke inkludert med mindre det står uttrykkelig i prisnotatet.

## Utvikling

```sh
npm install                         # i roten av repoet
npm run sync-data                   # hent ny katalog fra Supabase
npm run dev                         # synkroniserer og starter Astro
npm test                            # node --test
npm run typecheck
npm run build                       # synkroniserer og prerenderer
npm run preview                     # synkroniserer og kjører den lokalt (astro dev; Vercel-adapteren har ingen preview)
```

Supabase-prosjektet og migrasjonene ligger i `supabase/`. Kjør Supabase CLI fra `apps/festivaler` når migrasjonene skal pushes.
