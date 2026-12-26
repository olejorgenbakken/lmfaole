# presentasjoner

Presentasjonene mine på [lmfaole.party/presentasjoner/](https://lmfaole.party/presentasjoner/): en liste over foredragene, og for hvert av dem
innholdet slide for slide (tekst, bilder, lenker og notater) og presentasjonen til nedlasting som PDF, PowerPoint eller HTML. Selve
`.pptx`-filene fra foredragene og arbeidsgiver-malen er ikke med her, bare den generiske utgaven i `nedlasting/`. Alle lages i PowerPoint (`.pptx`).

- Astro på Vercel. Alt ligger under Astros `base` `/presentasjoner`, på samme origin som de andre appene; ruten
  `lmfaole.party/presentasjoner*` peker på Vercel-prosjektet ved cutover (se «Bøtta i Supabase»), ikke før.
- Sidene bygges fra `content/` (forhåndsrendret): `/presentasjoner/` og `/presentasjoner/<mappe>/`. Bildene i `bilder/` blir med i bygget.
- Diagrammene tegnes av designsystemet fra tallene i `presentasjon.json`, ikke lagret som bilder. `src/lib/chart.ts` velger formen etter
  designsystemets egne grenser, og `src/components/slide-charts.tsx` tegner den: tre til ti kategorier blir søyler (område der presentasjonen har
  en linje), tall for få til et diagram leses som nøkkeltall, og et diagram over grensene (mer enn fem serier eller ti kategorier) tegnes
  ikke — da beholder sliden bildet sitt. Reserveslidene får ingen diagrammer på siden: de står alt inne i en utvidelse, og diagrammet har
  sin egen («Vis tallene»). I den nedlastede fila, som ikke har den utvidelsen, er de med.
- Hver presentasjon kan lastes ned i tre formater, alle under `/presentasjoner/<mappe>/<navnet på .pptx>` med formatets endelse
  (`src/lib/deck.ts`, `DOWNLOADS`). Bare presentasjoner som finnes i `content/` kan hentes, og hvert endepunkt sender bare sitt eget format.
  - `.pdf` og `.pptx` ligger i repoet, i `content/<mappe>/nedlasting/`, og i Supabase Storage-bøtta `presentasjoner` under nøkkelen
    `<mappe>/<filnavn>`. Endepunktet (`src/lib/download.ts`) sender ikke fila selv, men omdirigerer til Storage: til en signert URL det ber om
    med service-role-nøkkelen (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` i Vercel-prosjektets env, bare på serveren; bøtta er privat), eller
    til bøttas offentlige adresse om `PRESENTASJONER_PUBLIC_STORAGE_URL` er satt i stedet (`src/lib/storage.ts`). Er ingen av dem satt, eller
    fila ikke er lastet opp ennå, får lenka 404-siden — som før, da fila manglet i R2.
  - `.html` lages i det svaret skrives (`src/pages/[slug]/[file].html.ts`): samme komponenter som siden (`src/components/talk-document.tsx`) og
    samme stilark, lagt inline, i én fil uten script. Bildene står som alt-tekst, slik videoene gjør, og diagrammene er tegnet ferdig.
    Skriftene hentes fra nettstedet, så åpnet fra disk brukes leserens egen skrift.
  - `?vis` på samme adresse (`SHOW` og `talkView` i `src/lib/deck.ts`) åpner presentasjonen som slideshow i nettleseren, sendt `inline`:
    én slide om gangen, med piltaster, mellomrom, sveip og knapper, `F` for fullskjerm, `N` for notater og `O` for oversikt (en `dialog`), og `#<n>` i adressen går til en
    slide. Slidene er 16:9-flater midt i vinduet (fra nettbrettbredde og liggende format) der alt skalerer med flata, som på en slide: rot-størrelsen følger bredden på flata, så designsystemets rem-baserte komponenter og diagrammer vokser og krymper sammen (et diagram tegnes én gang og beholder formen 640×200, så akser og tekst følger flata; «Vis tallene» skjules, tallene står i notatene og i nedlastingen). Hver slide har en fast layout (`showLayout` i `src/components/slideshow.tsx`), valgt automatisk fra innholdet: forside og sluttside (mørke), skilleark (bare tittelen), bilde venstre/høyre/i kant (fra layoutnavnet i `.pptx`), ett diagram med takeaway, to diagrammer ved siden av hverandre, tre steg (tre punkter), ett utsagn (ett punkt) og liste (øvrige). Linjen over tittelen, teksten, figurene og kilden har hver sin plass (`data-layout` og rutenettsområder i `slideshow.ts`). Flata er satt til høyden over knappelinja, så kilden aldri skjules, og teksten arver størrelsen fra layouten (liste og utsagn stort, forsiden dempet undertittel, tall store); innholdet står rett under tittelen (ett venstrekant, tre nivåer) uten å flyte midt på flata. Flata ligger på en dempet bakgrunn med skygge. På smale eller stående skjermer fyller slidene skjermen. Slidene ligger i en vannrett bane med CSS scroll-snap (`scroll-snap-type`, `scroll-snap-stop`), så byttet er nettleserens egen glidning (rett hopp med `prefers-reduced-motion`), og slidene som ikke vises er `inert`. Svipe og rulling virker også. Der nettleseren har CSS-karusell (`::scroll-button()` og `::scroll-marker`, Chrome 135+) er pilene i knappelinja nettleserens egne (`::scroll-button()`, fra nettbrettbredde) og en rad med markører øverst erstatter framdriftslinja; andre nettlesere beholder knappelinja og linja.
    en linje øverst viser framdriften, og i fullskjerm skjules knappelinja når musa hviler. Diagrammene er designsystemets egne, tegnet fra tallene
    i innebygde PowerPoint-diagrammer. Reserveslidene kommer sist. Den er laget i det svaret skrives (`src/lib/slideshow.ts`, `src/components/slideshow.tsx`): samme
    komponenter og stilark som siden, og bildene vises i full størrelse. Designsystemet har ikke noe slideshow, så dette er det ene stedet
    appen har egen CSS og eget script (i fila, ikke på sidene). Uten script står alle slidene under hverandre.
    Knappen «Se som slideshow» står sist blant de fire i rail-en, og er den eneste som ikke er en nedlasting.
- Ingen informasjonskapsler og ingen service worker.
- Sikkerhetshodene står i `@lmfaole/web/headers` (serverens svar) og `vercel.json` (de bygde filene, `/presentasjoner` og `/presentasjoner/(.*)`). En test (`src/headers.test.ts`) passer på at de er like.
- Astro-oppsettet (Vercel-adapteren), dokumentet, 404-siden, stilarket og tsconfig er felles for Astro-appene, i `packages/web` (`@lmfaole/web`).

## Struktur

```
content/<år>-<måned>-<tittel>/
  presentasjon.json   # innholdet i .pptx-filen (påkrevd, se under)
  README.md           # fakta, tidsplan, kilder, kreditering (se maler/README-mal.md)
  bilder/             # bildene som brukes, og KREDITERING.md
maler/                # README-mal.md, lmfaole-mal.pptx
scripts/              # pptx_to_json.py, check.py, deck_outline.py, build_deck.py, deck_guard.py, export.sh, upload-downloads.ts
skills/               # skills for å lage presentasjoner
presentasjon.schema.json
src/                  # nettstedet
```

Presentasjonen slik den ble holdt, og arbeidsgiver-malen, ligger utenfor repoet: det er offentlig. `maler/lmfaole-mal.pptx` er unntaket
(`.gitignore` ignorerer `*.pptx`, men ikke den) — den er vår egen mal, og uten den kan ingen bygge decket som lastes ned.

## Konvensjoner

- Format: PowerPoint (`.pptx`)
- Én mappe per presentasjon i `content/`. Mappenavnet er adressen.
- Hver presentasjon har en `README.md` basert på `maler/README-mal.md` (retningslinjer: `skills/presentation-readme/SKILL.md`)
- Hver presentasjon har en `presentasjon.json`, siden `.pptx`-filen ikke er her

## presentasjon.json

Det repoet tar vare på av selve presentasjonen. For hver slide lagres:

- layout, tittel og tekst (etter plassholder);
- tekstbokser;
- bilder (som filer i `bilder/`, med alt-tekst);
- diagrammer, med tallene de er tegnet av (kategorier og én serie per rad);
- video og lyd;
- lenker;
- tidsstempel og foredragsnotater.

Formatet er `presentasjon.schema.json`. Øverst i filen kan du skrive inn for hånd det `.pptx`-filen ikke vet: `summary` (én setning om hva den
handler om), `event` (arrangementet), `date` (`ÅÅÅÅ-MM-DD`) og `duration` (minutter). Nettstedet viser dem, og `pptx_to_json.py` beholder dem.

Lag eller oppdater filen etter hver endring i `.pptx`-filen:

```bash
python3 -m venv /tmp/pptxvenv && /tmp/pptxvenv/bin/pip install python-pptx
/tmp/pptxvenv/bin/python scripts/pptx_to_json.py <sti til>/<tittel>.pptx content/<mappe>
python3 scripts/check.py
```

Bilder skrevet med `null` mangler i `bilder/`; legg dem dit og kjør på nytt.

`scripts/check.py` kjøres av `npm test` (og dermed i CI). Den krever at:

- hver mappe `content/<år>-…` har `README.md` og en gyldig `presentasjon.json`;
- slidene er nummerert uten hull;
- bildene finnes;
- alle bilder og videoer har alt-tekst eller er merket som dekorative;
- hver serie i et diagram har én verdi per kategori.

## PowerPoint og PDF til nedlasting

Det som lastes ned er ikke presentasjonen slik den ble holdt, men en generisk utgave bygd av `presentasjon.json` og `maler/lmfaole-mal.pptx`,
vår egen mal. Da ser nedlastingen ut som nettstedet, og ingenting av arbeidsgiverens merkevare publiseres. PDF-en eksporteres fra den samme
fila, så alle tre formatene er samme utgave.

```bash
python3 -m venv /tmp/pptxvenv && /tmp/pptxvenv/bin/pip install python-pptx pillow
scripts/export.sh <mappe>              # begge; eller --pptx / --pdf
```

Skriptet (macOS og Microsoft PowerPoint, som lager PDF-en) lager et outline med `deck_outline.py`, bygger `.pptx`-en med `build_deck.py`,
lagrer den som PDF gjennom PowerPoint (programmet er sandkasset og skriver bare i sin egen mappe), legger begge i
`content/<mappe>/nedlasting/` og laster dem opp til Storage-bøtta med `scripts/upload-downloads.ts` om `SUPABASE_URL` og
`SUPABASE_SERVICE_ROLE_KEY` er satt i miljøet — ellers sier det fra, og opplastingen gjøres senere med:

```bash
SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npm run upload:downloads -- <mappe>   # eller uten mappe: alle
npm run upload:downloads -- --dry-run                                          # hva som ville blitt lastet opp
```

Opplastingen er idempotent (samme nøkkel overskrives), så den kan kjøres på nytt etter hver endring — til den er kjørt, gir knappene 404.
Sett `PPTX_PYTHON` om python-pptx ligger et annet sted. Samme filer legges også i `content/<mappe>/nedlasting/` og tas med i git, så du kan
åpne dem lokalt og se historikken. Der er `.pptx`-en vår generiske utgave, aldri den som ble holdt.

Den generiske utgaven og presentasjonen som ble holdt har samme filnavn, og Storage-nøkkelen *er* det navnet, så en feil fil ville lagt
arbeidsgiverens mal på en offentlig adresse. To vakter hindrer det: skriptet bygger i en mappe det lager selv og laster opp nøyaktig de
filene (det tar ingen sti; `upload-downloads.ts` leser bare `content/<mappe>/nedlasting/`), og `scripts/deck_guard.py` nekter en `.pptx` der
temaet, malen, layoutene eller dokumentegenskapene nevner arbeidsgiveren, eller der en layout ikke finnes i vår egen mal. Den kan kjøres
alene: `python3 scripts/deck_guard.py <fil> --template maler/lmfaole-mal.pptx`.

### Bøtta i Supabase (gjøres én gang, i dashboardet)

Ingen nøkler finnes i repoet, og ingen skript her oppretter ressurser i kontoen — bøtta lages for hånd:

1. Supabase-dashboardet → prosjektet → **Storage** → **New bucket**: navn `presentasjoner`, **Public bucket av** (privat; nedlasting går
   gjennom signerte URL-er). Ingen filstørrelse- eller MIME-begrensninger trengs ut over standard; vil du sette dem, er det PDF og PPTX som
   skal inn.
2. **Project Settings → API**: kopier prosjektets URL og `service_role`-nøkkelen. Sett dem som miljøvariabler i Vercel-prosjektet
   (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; Production, og Preview om en preview skal kunne laste ned). Nøkkelen går forbi
   row-level security: den skal aldri ha `PUBLIC_`-prefiks og aldri inn i en fil her.
   Alternativet, om bøtta heller skal være offentlig: skru på **Public bucket** i stedet, og sett
   `PRESENTASJONER_PUBLIC_STORAGE_URL=https://<prosjekt>.supabase.co/storage/v1/object/public/presentasjoner` i Vercel — da holdes ingen nøkkel.
3. Last opp filene som alt finnes: `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npm run upload:downloads` (alle mapper), og sjekk i
   dashboardet at nøklene er `<mappe>/<filnavn>.pdf` og `.pptx`.
4. Deploy en Vercel-preview og prøv begge nedlastingene og HTML-lenka før ruten flyttes. Produksjon svarer fra Cloudflare til dette er
   verifisert; `lmfaole.party/presentasjoner*` peker på Vercel-prosjektet først da, og R2-bøtta beholdes til den nye ruten har gått noen dager.

Malen lages for hånd i PowerPoints utformingsvisning — python-pptx kan fylle maler, ikke lage dem. 16:9, Atkinson Hyperlegible, fargene fra
`theme.css`, og fire layouter som `deck_outline.py` bruker: `Forside`, `Skilleark`, `Innhold` og `Bilde`. Innholdslayouten bør krympe tekst
som flyter over, siden slidene her kan ha mange linjer.

## Utvikle

```sh
npm run dev          # astro dev, på http://localhost:4321/presentasjoner/
npm test             # node --test og scripts/check.py
npm run typecheck
npm run build
npm run preview      # bygger og kjører den bygde siden lokalt
```

Lokalt, uten `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` (eller `PRESENTASJONER_PUBLIC_STORAGE_URL`) i miljøet, gir PDF- og
PowerPoint-lenkene 404-siden (HTML-lenka virker, den lages av serveren) — det er også svaret en besøkende får om env ikke er satt i Vercel.
Med variablene satt (`.env.local`, gitignorert) omdirigerer de til Storage som i produksjon.

Deploy skjer fra Vercel-prosjektet for appen (root directory `apps/presentasjoner`) ved push til `main`, når cutover over er gjort.

## Vercel Blob (alternativ til Supabase Storage)

Nedlastingene (`.pdf`/`.pptx`) kan ligge i Vercel Blob i stedet for Supabase Storage-bøtta, for å avlaste Supabase
free tier. Økonomisk: Blob Hobby inkluderer 1 GB lagring og 10 GB båndbredde/mnd uten ekstra kostnad; filene her er
~7 MB til sammen. Oppsett når det tas i bruk: opprett en Blob-store i Vercel-prosjektet `lmfaole-presentasjoner`
(Storage → Create → Blob, private), last opp med `put('<mappe>/<filnavn>', file, { access: 'private' })` fra
`@vercel/blob` (token `BLOB_READ_WRITE_TOKEN` settes automatisk i prosjektets env), og la `src/lib/storage.ts`
omdirigere til en signert Blob-URL i stedet for Supabase. Inntil da er Supabase-bøtta den aktive kilden; ikke slett den
før Blob er verifisert med en ekte nedlasting.
