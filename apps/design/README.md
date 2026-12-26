# design

The design system behind lmfaole's apps: its tokens, its guides and a page for every component, built from the system itself.

- Astro på Vercel (`vercel.json`), på `lmfaole.party/design` og `lmfaole.party/design/*`. Alt ligger under Astros `base` `/design`.
- Oppsettet appene deler (Astro-konfigurasjonen, dokumentet og 404-siden, sikkerhetshodene, tsconfig) kommer fra `@lmfaole/web` (`packages/web`).
- Ingen informasjonskapsler og ingen service worker.
- Guidene er `src/content/guides/<seksjon>/<navn>.mdx` (en innholdssamling, `src/content.config.ts`), i rekkefølgen i `src/lib/guides.ts`.
  Forsiden viser dem per seksjon, og hver guide er `/design/<seksjon>/<navn>/`, tegnet med designsystemets `Prose` og `PROSE`. Alt er bygd på
  forhånd; funksjonen svarer bare på 404.
- Menyen er `SideNav`, med hver seksjon som en gruppe og hver guide i den (`navGroups`). En guide har «På denne siden» med sine `h2`-er
  (`PageContents`, i en rute ved siden av teksten) og nederst guiden før og etter i seksjonen (`Pager`, `neighbours`).
- Komponentene: `/design/components/` per gruppe, og en side per komponent på `/design/components/<navn>/`. Alt kommer fra
  designsystemets katalog og historier (`@lmfaole/designsystem/catalogue`, `…/catalogue/stories`, `…/stories/*`), lest i Node under bygget
  (`src/integrations/catalogue.ts`) og gitt til sidene som virtuelle moduler, fordi forhåndsrenderingen kjører i funksjonens kjøretid uten
  filsystem og uten TypeScript. En side har, i denne rekkefølgen: bruk (komponentens JSDoc og historiens tekst), en `Playground` med de enkle
  egenskapene (øya `PlaygroundIsland`, som laster bare sin egen komponent), egenskapene som `PropsTable`, de navngitte typene, og hver historie
  som et fast eksempel med koden (`CodeExample`, tegnet på serveren av `src/lib/examples.ts`, uten Storybook).
- En komponent som ikke kan stå alene i et eksempel (den tegner `<main>`, ligger fast mot en kant av skjermen, spiller gjennom sidens ene
  spiller, eller er et mønster i Storybook allerede) er et mønster: siden ligger på `/design/patterns/<navn>/` ved mønsterguidene, uten
  playground og med grunnen (`patternReason`). Listen regnes ut; `catalogue.test.ts` holder den.
- `storybook/test` (bare historienes `play`) er en stubb (`src/lib/storybook-test.ts`), så appen trenger ikke Storybook.
- `/design/manifests/components.json` er katalogen som data.
- Prosaen er engelsk (`Document lang="en"`); komponentenes egne ord er norske.
- Sikkerhetshodene står i `@lmfaole/web/headers` (funksjonens svar) og `vercel.json` (de bygde filene). En test passer på at de er like.

## Utvikling

```sh
npm install          # i roten av repoet
npm run dev          # astro dev
npm test             # node --test
npm run typecheck
npm run build
npm run preview      # kjører den lokalt (astro dev; Vercel-adapteren har ingen preview)
```

Vercel publiserer fra `main` (`npm run deploy` er `vercel deploy --prod` for hånd); en push som rører appen, testes og bygges av `.github/workflows/design.yml`.
