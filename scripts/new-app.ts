/** A new Astro app at https://lmfaole.party/<name>/, made as the others are (`@lmfaole/web`, `@lmfaole/designsystem`): `apps/<name>` with its config,
 *  `vercel.json` (the Astro framework, the rewrite from its base to the built files, the security headers for its paths), a front page and a 404,
 *  the security headers and their test, the design system's skills, its docs; its workflow `.github/workflows/<name>.yml` (which calls
 *  `astro-app.yml`: build and test only), its row in the README, and a placeholder rewrite in `apps/forside/vercel.json` proxying
 *  `lmfaole.party/<name>` and `lmfaole.party/<name>/*` to its Vercel project once that exists. Nothing is installed, built or deployed:
 *  `npm install` at the root next, then the app's own checks, then a Vercel project with root directory `apps/<name>` whose Git integration
 *  deploys it; the placeholder destination is replaced with the project's real address before the path goes live.
 *
 *  A name that is taken is refused: an app or package of that name, a workflow, a page of the front page, or a path a rewrite in
 *  `apps/forside/vercel.json` already proxies.
 *
 *  node scripts/new-app.ts <name> [--description "…"] [--title "…"] */

import { print } from "./print.ts"
import { execFileSync } from "node:child_process"
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { parseArgs } from "node:util"

import { field, isFields, list, text as stringOf } from "@lmfaole/worker/json"
import { vercelHeaders } from "@lmfaole/web/headers"

const ROOT = resolve(import.meta.dirname, "..")
const WEB = join(ROOT, "packages/web")
const ZONE = "lmfaole.party"

export const NAME = /^[a-z][a-z0-9-]*$/

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"))

/** A package.json's `dependencies` or `devDependencies`, by name; none where it has none. */
function dependencies(manifest: unknown, kind: "dependencies" | "devDependencies"): Record<string, string> {
  const found = field(manifest, kind)
  if (!isFields(found)) return {}
  return Object.fromEntries(Object.entries(found).flatMap(([name, range]) => (typeof range === "string" ? [[name, range]] : [])))
}
const sorted = (record: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(record).toSorted(([a], [b]) => a.localeCompare(b)))

/** A TypeScript string in single quotes. */
const quoted = (text: string): string => `'${text.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`

/** `notater` → `Notater`, `mine-lister` → `Mine lister`. */
export const titleOf = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1).replaceAll("-", " ")

/** Why a rewrite source in `apps/forside/vercel.json` stands in the way of an app called `name`; none, it does not. */
export function rewriteRefusal(name: string, sources: readonly string[]): string | null {
  const taken = sources.find((source) => source === `/${name}` || source.startsWith(`/${name}/`))
  return taken === undefined ? null : `/${name} is taken by the rewrite ${taken} in apps/forside/vercel.json`
}

/** Why `name` cannot be a new app; none, it can. */
export function refusal(name: string): string | null {
  if (!NAME.test(name)) return `«${name}» is not a name: a lowercase letter, then lowercase letters, digits and hyphens ([a-z][a-z0-9-]*)`
  for (const dir of ["apps", "packages"]) if (existsSync(join(ROOT, dir, name))) return `${dir}/${name} is there already`
  if (existsSync(join(ROOT, ".github/workflows", `${name}.yml`))) return `.github/workflows/${name}.yml is there already`
  if (readdirSync(join(ROOT, "apps/forside/src/pages")).some((page) => page.replace(/\.(astro|ts)$/, "") === name))
    return `/${name} is a page of the front page (apps/forside)`
  const forside = readJson(join(ROOT, "apps/forside/vercel.json"))
  const sources = list(field(forside, "rewrites")).flatMap((rewrite) => stringOf(field(rewrite, "source")) ?? [])
  return rewriteRefusal(name, sources)
}

/** The files of the app, by their path in `apps/<name>`. */
export function appFiles(name: string, title: string, description: string): Record<string, string> {
  const web = readJson(join(WEB, "package.json"))
  // The versions `@lmfaole/web` is written for, as every app names them (`apps.test.ts` there holds them to it); the conventions and the
  // Postgres client come through that package, so an app does not name them.
  const shared = Object.fromEntries(
    Object.entries(dependencies(web, "dependencies")).filter(([dependency]) => dependency !== "@lmfaole/worker" && dependency !== "postgres"),
  )
  const manifest = {
    name,
    private: true,
    type: "module",
    description,
    engines: { node: ">=24" },
    scripts: {
      dev: "astro dev",
      build: "astro build",
      preview: "astro build && astro preview",
      deploy: "vercel deploy --prod",
      test: "node --test",
      typecheck: "tsc --noEmit",
      skills: "designsystem-skills",
      "skills:check": "designsystem-skills --check",
    },
    dependencies: sorted({ ...shared, "@lmfaole/web": "*" }),
    devDependencies: sorted(dependencies(web, "devDependencies")),
  }
  const base = `/${name}`
  const vercel = {
    $schema: "https://openapi.vercel.sh/vercel.json",
    framework: "astro",
    // Astro writes the built files without the base, while every address carries it; the rewrites join them.
    rewrites: [
      { source: base, destination: "/" },
      { source: `${base}/(.*)`, destination: "/$1" },
    ],
    headers: [vercelHeaders(base), vercelHeaders(`${base}/(.*)`)],
  }
  return {
    "package.json": `${JSON.stringify(manifest, null, 2)}\n`,
    "astro.config.ts": `import { appConfig } from '@lmfaole/web/config'

// ${title} at https://${ZONE}${base}/ on Vercel (its own project, root directory \`apps/${name}\`; \`apps/forside\`'s rewrites proxy \`${base}\` and
// \`${base}/*\` to it). The origin is shared with the other apps, so everything of the site is under the base \`${base}/\`; it has no cookies and
// no service worker.
export default appConfig({ base: '${base}' })
`,
    "vercel.json": `${JSON.stringify(vercel, null, 2)}\n`,
    "tsconfig.json": `{\n  "extends": "@lmfaole/web/tsconfig.app.json"\n}\n`,
    ".gitignore": "node_modules/\ndist/\n.astro/\n.vercel/\n",
    "CLAUDE.md": "@AGENTS.md\n",
    "src/env.d.ts": `/// <reference types="@lmfaole/web/env" />\n`,
    "src/middleware.ts": `import { secured } from '@lmfaole/web/middleware'

/** Every answer of the function (the 404) gets the security headers; a built page has them from \`vercel.json\`. */
export const onRequest = secured((_context, next) => next())
`,
    "src/headers.test.ts": `import { testVercelHeaders } from '@lmfaole/web/testing'

testVercelHeaders(new URL('../vercel.json', import.meta.url), '${base}/(.*)')
`,
    "src/pages/index.astro": `---
export const prerender = true
// \`${base}/\`: the front page of ${title}. Built ahead of time.
import { PageHeader } from '@lmfaole/designsystem/components/page-header'
import Document from '@lmfaole/web/document.astro'

const TITLE = ${quoted(title)}
const DESCRIPTION = ${quoted(description)}
---

<Document title={TITLE} description={DESCRIPTION} url={new URL(import.meta.env.BASE_URL, Astro.site).href}>
  <PageHeader title={TITLE} description={DESCRIPTION} />
</Document>
`,
    "src/pages/404.astro": `---
// An address under \`${base}/\` that no page owns, back to the front page of the app.
import NotFound from '@lmfaole/web/not-found.astro'
---

<NotFound app={${quoted(title)}} />
`,
    "AGENTS.md": `# AGENTS.md

${title} at <https://${ZONE}${base}/>, Astro on Vercel. Read \`README.md\` first.

- UI follows the design system's skills in \`.claude/skills/\` (\`npm run skills\`, checked in CI): components and tokens only, no \`className\`, \`style\` or
  stylesheet of our own, Norwegian bokmål on screen.
- Its own Vercel project (root directory \`apps/${name}\`); \`apps/forside\`'s rewrites proxy \`${ZONE}${base}\` and \`${ZONE}${base}/*\` to it: never a
  custom domain.
- Everything of the site is under the base \`${base}/\` (\`import.meta.env.BASE_URL\`, never a hard-coded \`/…\`), on an origin shared with other apps: no cookies,
  no service worker.
- Data, where the app has any, is a schema in the shared Supabase project, read only through \`@lmfaole/web/db\`; a scheduled job in \`apps/jobs\`
  writes it. What every app shares is \`@lmfaole/web\` (\`packages/web\`): the Astro config, the document and the 404, the security headers, the
  middleware, the tsconfig. Change it there, for every app, not here; what is this app's own stays here.
- Security headers: \`@lmfaole/web/headers\` and \`vercel.json\` say the same (\`src/headers.test.ts\` checks it).
- Check before saying done: \`npm test\`, \`npm run typecheck\`, \`npm run build\`, and \`npm run preview\` to see the built app as it runs.

## Git: work on main

- Everything is committed straight to \`main\` and pushed. Before a push, the checks above pass. Never \`--force\`.
- The design system is the workspace \`packages/designsystem\` of this repository (\`"@lmfaole/designsystem": "*"\`); after a change to its skills, \`npm run skills\` brings them in step.
`,
    "README.md": `# ${name}

${description}

- Astro på Vercel, i sitt eget prosjekt (rotkatalog \`apps/${name}\`). \`forside\` eier \`${ZONE}/*\` og proxyer \`${base}\` og \`${base}/*\` hit med
  rewrites i \`apps/forside/vercel.json\`; destinasjonen der er en plassholder (\`PLACEHOLDER-${name}.vercel.app\`) til prosjektet finnes og den
  ekte adressen settes inn. Ingen custom domain. Alt ligger under Astros \`base\` \`${base}\`.
- Oppsettet appene deler (Astro-konfigurasjonen med Vercel-adapteren, dokumentet og 404-siden, sikkerhetshodene, tsconfig) kommer fra
  \`@lmfaole/web\` (\`packages/web\`). Data, der appen har noen, er et skjema i det felles Supabase-prosjektet, lest gjennom \`@lmfaole/web/db\`.
- Ingen informasjonskapsler og ingen service worker.
- Sikkerhetshodene står i \`@lmfaole/web/headers\` (svarene som lages) og \`vercel.json\` (de bygde filene). En test passer på at de er like.

## Utvikling

\`\`\`sh
npm install          # i roten av repoet
npm run dev          # astro dev
npm test             # node --test
npm run typecheck
npm run build
npm run preview      # bygger og kjører den bygde appen lokalt (astro preview)
\`\`\`

Deploy skjer fra Vercel-prosjektet ved push til \`main\` (Git-integrasjonen, eller \`npm run deploy\` med Vercel CLI). En push som rører appen,
testes, typesjekkes og bygges av \`.github/workflows/${name}.yml\` (stegene er \`astro-app.yml\` sine); den publiserer ingenting.
`,
  }
}

/** The app's workflow: when it runs, and the steps of `astro-app.yml`. */
export const workflow = (name: string, title: string): string => {
  // A list of its own lines, as oxfmt would write it: the one-line form is longer than the repository's lines.
  const paths = [
    `apps/${name}/**`,
    "packages/designsystem/**",
    "packages/web/**",
    "packages/worker/**",
    "package-lock.json",
    `.github/workflows/${name}.yml`,
    ".github/workflows/astro-app.yml",
  ]
    .map((path) => `\n      - ${path}`)
    .join("")
  return `name: ${name}

# Every push that touches the app is tested, type-checked and built; deploying is Vercel's Git integration on the app's own project
# (${ZONE}/${name}: ${title}). The steps are \`astro-app.yml\`'s.
on:
  push:
    paths:${paths}
  pull_request:
    paths:${paths}
  workflow_dispatch:

concurrency:
  group: ${name}-\${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read

jobs:
  build:
    uses: ./.github/workflows/astro-app.yml
    with:
      app: apps/${name}
`
}

/** The README with a row for the app in its table, among the other apps in order. */
export function withReadmeRow(readme: string, name: string, description: string): string {
  const lines = readme.split("\n")
  const row = `| \`apps/${name}\` | ${description} (Astro on Vercel) | ${ZONE}/${name} |`
  const apps = lines.flatMap((line, i) => (line.startsWith("| `apps/") ? [i] : []))
  const [first] = apps
  if (first === undefined) throw new Error("README.md has no row of an app to put the new one next to")
  const after = apps.filter((i) => (lines[i] ?? "") < row).at(-1)
  lines.splice(after === undefined ? first : after + 1, 0, row)
  return lines.join("\n")
}

/** The formatting with the app among the ones that write single quotes, as its template does; the list stays in order. */
export function withSingleQuotes(config: string, name: string): string {
  const found = /"files": \[("packages\/web\/\*\*"[^\]]*)\]/u.exec(config)
  const written = found?.[1]
  if (found === null || written === undefined) throw new Error(".oxfmtrc.json has no single-quote override with packages/web/** to put the app in")
  const files = [...new Set([...written.split(", "), `"apps/${name}/**"`])]
  const [web, ...apps] = files
  return config.replace(found[0], `"files": [${[web, ...apps.toSorted()].join(", ")}]`)
}

/** `apps/forside/vercel.json` with a placeholder rewrite for the app, as the other apps' are until their projects exist. */
export function withForsideRewrite(config: string, name: string): string {
  const entry = [
    "    {",
    `      "source": "/${name}",`,
    `      "destination": "https://PLACEHOLDER-${name}.vercel.app/${name}"`,
    "    },",
    "    {",
    `      "source": "/${name}/:path*",`,
    `      "destination": "https://PLACEHOLDER-${name}.vercel.app/${name}/:path*"`,
    "    }",
  ].join("\n")
  const closing = '\n  ],\n  "headers":'
  if (!config.includes(closing)) throw new Error("apps/forside/vercel.json has no rewrites list before its headers to put the app in")
  return config.replace(closing, `,\n${entry}${closing}`)
}

/** The app's files, its favicon, its workflow, its row in the README, its placeholder rewrite and the design system's skills, written. */
function make(app: { readonly name: string; readonly title: string; readonly description: string }): void {
  const { name, title, description } = app
  const dir = join(ROOT, "apps", name)
  for (const [path, content] of Object.entries(appFiles(name, title, description))) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), content)
  }
  copyFileSync(join(WEB, "assets/favicon.ico"), join(dir, "public/favicon.ico"))
  writeFileSync(join(ROOT, ".github/workflows", `${name}.yml`), workflow(name, title))
  writeFileSync(join(ROOT, "README.md"), withReadmeRow(readFileSync(join(ROOT, "README.md"), "utf8"), name, description))
  writeFileSync(join(ROOT, ".oxfmtrc.json"), withSingleQuotes(readFileSync(join(ROOT, ".oxfmtrc.json"), "utf8"), name))
  const forside = join(ROOT, "apps/forside/vercel.json")
  writeFileSync(forside, withForsideRewrite(readFileSync(forside, "utf8"), name))
  // The design system's skills, as every app has them (`npm run skills:check` in CI).
  execFileSync("npm", ["run", "skills", "--silent"], { cwd: dir, stdio: "inherit" })
}

function main(): void {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { description: { type: "string" }, title: { type: "string" } } })
  const name = positionals[0]
  if (name === undefined || positionals.length > 1) {
    console.error('node scripts/new-app.ts <name> [--description "…"] [--title "…"]')
    process.exit(2)
  }
  const why = refusal(name)
  if (why !== null) {
    console.error(`new-app: ${why}`)
    process.exit(1)
  }
  const title = values.title ?? titleOf(name)
  const description = values.description ?? `${title} på ${ZONE}/${name}/`
  make({ name, title, description })
  print(`apps/${name}: made, with .github/workflows/${name}.yml, a row in README.md, its place in .oxfmtrc.json and a placeholder rewrite in
apps/forside/vercel.json.

Next: npm install (at the root), then in apps/${name}: npm test, npm run typecheck, npm run build, npm run preview.
Then a Vercel project with root directory apps/${name} (its Git integration deploys on a push to main), and the placeholder destination in
apps/forside/vercel.json replaced with the project's real address; ${ZONE}/${name} is the app's from then on.`)
}

if (process.argv[1] === import.meta.filename) main()
