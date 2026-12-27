// What every workspace of the repository keeps to, so the shared setup (README «Shared setup») stays shared: each has `test` and `typecheck`, its
// tsconfig reaches the shared strictness (`@lmfaole/worker/tsconfig.base.json`), a dependency named by more than one has the same range in each,
// every app is a Vercel project (`vercel.json`, no `wrangler.jsonc` and no `workers/`), and no workflow deploys: Vercel's Git integration does,
// so CI only builds and tests (the Astro apps through `astro-app.yml`, inventory and the jobs through their own workflows). `KNOWN` holds what
// does not keep to it yet, each with why: it must stay exactly so, so a fix fails here until its line goes.
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { parseJsonc } from "@lmfaole/worker/conventions"
import { field, isFields, list, text } from "@lmfaole/worker/json"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const BASE = "packages/worker/tsconfig.base.json"

/** What does not keep to the conventions yet, by what it is. */
interface Known {
  readonly looser: Readonly<Record<string, readonly string[]>>
  readonly ranges: Readonly<Record<string, readonly string[]>>
}

const KNOWN: Known = {
  looser: {
    // Still to do: 17 errors in the design system's components with it (an optional prop given `undefined`).
    "packages/designsystem/tsconfig.json": ["exactOptionalPropertyTypes"],
  },
  ranges: {
    // The design system type-checks with TypeScript 6 (`@typescript/typescript6`), which Storybook's and Vite's tooling read.
    typescript: ["packages/designsystem"],
  },
}

const read = (path: string): string => readFileSync(join(ROOT, path), "utf8")
const manifest = (dir: string): unknown => JSON.parse(read(`${dir}/package.json`))
/** A field of a package.json that maps names to strings (`scripts`, `dependencies`), with what is not a string left out. */
function strings(dir: string, key: string): Record<string, string> {
  const found = field(manifest(dir), key)
  if (!isFields(found)) return {}
  return Object.fromEntries(Object.entries(found).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])))
}

const workspaces = list(field(manifest("."), "workspaces")).flatMap((pattern) => {
  const parent = (text(pattern) ?? "").replace(/\/\*$/u, "")
  return readdirSync(join(ROOT, parent))
    .map((name) => `${parent}/${name}`)
    .filter((dir) => existsSync(join(ROOT, dir, "package.json")))
    .toSorted()
})
const byName = new Map(workspaces.map((dir) => [text(field(manifest(dir), "name")), dir]))

test("the workspaces are found", () => {
  for (const dir of ["packages/web", "packages/worker", "apps/cv", "apps/jobs"]) assert.ok(workspaces.includes(dir), dir)
})

test("every workspace is tested and type-checked", () => {
  for (const dir of workspaces) {
    const scripts = strings(dir, "scripts")
    for (const script of ["test", "typecheck"]) assert.ok(script in scripts, `${dir}: no ${script} script`)
  }
})

/** Where a tsconfig's `extends` leads in the repository: a path, or a workspace's file by its package name; a package outside it (`astro/…`) is left out. */
function extended(file: string): string[] {
  const parents = field(parseJsonc(read(file)), "extends")
  return [parents]
    .flat()
    .filter((parent) => typeof parent === "string")
    .map((parent) => {
      if (parent.startsWith(".")) return relative(ROOT, join(ROOT, dirname(file), parent))
      const [scope = "", name = "", ...rest] = parent.split("/")
      const dir = byName.get(`${scope}/${name}`)
      return dir === undefined ? undefined : `${dir}/${rest.join("/")}`
    })
    .filter((path) => path !== undefined)
}

function reachesBase(file: string, seen = new Set<string>()): boolean {
  if (file === BASE) return true
  if (seen.has(file) || !existsSync(join(ROOT, file))) return false
  seen.add(file)
  return extended(file).some((parent) => reachesBase(parent, seen))
}

test("every tsconfig has the shared strictness", () => {
  const tsconfigs = [
    ...workspaces.map((dir) => `${dir}/tsconfig.json`).filter((file) => existsSync(join(ROOT, file))),
    "scripts/tsconfig.json",
    "tsconfig.base.json",
  ]
  const looser = tsconfigs.filter((file) => !reachesBase(file))
  assert.deepEqual(looser, [], "these do not extend @lmfaole/worker/tsconfig.base.json (or what extends it)")
})

test("no tsconfig turns off what the shared one turns on", () => {
  const base = field(parseJsonc(read(BASE)), "compilerOptions")
  const strict = Object.keys(isFields(base) ? base : {}).filter(
    (option) => field(base, option) === true && !["noEmit", "skipLibCheck", "allowImportingTsExtensions"].includes(option),
  )
  const files = [
    ...workspaces.flatMap((dir) =>
      readdirSync(join(ROOT, dir))
        .filter((file) => /^tsconfig.*\.json$/u.test(file))
        .map((file) => `${dir}/${file}`),
    ),
    "scripts/tsconfig.json",
  ]
  const looser: Record<string, string[]> = {}
  for (const file of files) {
    const compilerOptions = field(parseJsonc(read(file)), "compilerOptions")
    const off = strict.filter((option) => field(compilerOptions, option) === false)
    if (off.length > 0) looser[file] = off
  }
  assert.deepEqual(looser, KNOWN.looser)
})

/** Every dependency's range, by the workspace (or the root, `.`) that names it; a workspace (`*`) is the one in the repository. */
function rangesByName(): Map<string, Map<string, string>> {
  const ranges = new Map<string, Map<string, string>>()
  for (const dir of [".", ...workspaces]) {
    const named = Object.entries({ ...strings(dir, "devDependencies"), ...strings(dir, "dependencies") }).filter(([, range]) => range !== "*")
    for (const [name, range] of named) ranges.set(name, (ranges.get(name) ?? new Map<string, string>()).set(dir, range))
  }
  return ranges
}

/** The workspaces whose range differs from the one most of them have, or none where they all agree. */
function differing(byDir: ReadonlyMap<string, string>): string[] | undefined {
  const counts = new Map<string, number>()
  for (const range of byDir.values()) counts.set(range, (counts.get(range) ?? 0) + 1)
  if (counts.size < 2) return undefined
  const usual = [...counts].toSorted((a, b) => b[1] - a[1])[0]?.[0]
  return [...byDir].filter(([, range]) => range !== usual).map(([dir]) => dir)
}

test("a dependency named by more than one workspace has the same range in each", () => {
  const mismatches: Record<string, string[]> = {}
  for (const [name, byDir] of rangesByName()) {
    const dirs = differing(byDir)
    if (dirs !== undefined) mismatches[name] = dirs
  }
  assert.deepEqual(mismatches, KNOWN.ranges, "the workspaces whose range differs from the others'")
})

test("every app is a Vercel project, and there is no workers/ and no wrangler.jsonc in an app", () => {
  assert.ok(!existsSync(join(ROOT, "workers")), "workers/ is gone: the jobs are apps/jobs")
  for (const dir of workspaces.filter((workspace) => workspace.startsWith("apps/"))) {
    assert.ok(existsSync(join(ROOT, dir, "vercel.json")), `${dir}: no vercel.json`)
    assert.ok(!existsSync(join(ROOT, dir, "wrangler.jsonc")), `${dir}: a wrangler.jsonc is left`)
  }
})

test("no workflow deploys, and every app has one that only builds and tests it", () => {
  const workflows = readdirSync(join(ROOT, ".github/workflows")).filter((file) => file.endsWith(".yml"))
  for (const file of workflows) {
    const source = read(`.github/workflows/${file}`)
    assert.ok(!/wrangler deploy|CLOUDFLARE_/u.test(source), `${file} still deploys to Cloudflare`)
  }
  for (const dir of workspaces.filter((workspace) => workspace.startsWith("apps/"))) {
    const name = dir.slice("apps/".length)
    assert.ok(workflows.includes(`${name}.yml`), `${dir} has no workflow`)
    // An Astro app's workflow is a caller of the shared build; inventory and the jobs keep their own.
    if (existsSync(join(ROOT, dir, "astro.config.ts")))
      assert.ok(
        read(`.github/workflows/${name}.yml`).includes(`uses: ./.github/workflows/astro-app.yml
    with:
      app: ${dir}`),
        `${name}.yml`,
      )
  }
})

/** Exact legacy/technical exceptions: each stores a deliberately variable source envelope or operational value, not domain attributes. */
const STRUCTURED_COLUMN_EXCEPTIONS = new Set([
  "app_private.entity_external_ids.metadata",
  "app_private.entity_relationships.metadata",
  "app_private.external_event_inbox.payload",
  "app_private.merge_log.before",
  "app_private.metadata_observations.field_value",
  "app_private.metadata_observations.raw_payload",
  "app_private.metadata_observations.metadata",
  "app_private.observability_collection_runs.metadata",
  "app_private.observability_metric_catalog.metadata",
  "app_private.observability_metric_samples.dimensions",
  "app_private.observability_sources.capabilities",
  "app_private.observability_sources.metadata",
  "app_private.sync_jobs.payload",
  "app_private.sync_jobs.result",
  "app_private.sync_runs.details",
  "app_private.sync_sources.config",
  "app_private.tmdb_enrichment_queue.payload",
  "gameplay.profile.value",
  "gameplay.state.value",
  "jobs.state.value",
  "music.state.value",
  "net._http_response.content",
  "net._http_response.headers",
  "net.http_request_queue.headers",
  "public.achievement_definitions.metadata",
  "public.books.metadata",
  "public.finn_watchlist_matches.raw_metadata",
  "public.game_titles.metadata",
  "public.health_measurements.value",
  "public.youtube_channels.metadata",
  "watching.letterboxd.raw",
  "watching.ratings.raw",
  "watching.state.value",
  "watching.watches.raw",
])

const GENERIC_COLUMN = /^(?:data|content|payload|details|attributes|properties|extra|value|metadata|config|raw)$|_(?:data|content|payload|attributes|properties|extra|value|metadata|config|raw)$/u
const MIGRATION_ROOTS = ["supabase/migrations", "apps/inventory/supabase/migrations", "apps/jobs/supabase/migrations", "packages/db"]

/** Find SQL files below the migration roots without depending on a shell or a generated file list. */
function migrationFiles(dir: string): string[] {
  if (!existsSync(join(ROOT, dir))) return []
  const inPackageDb = dir === "packages/db"
  const inPackageSchema = dir.startsWith("packages/db/") && !dir.endsWith("/migrations-pg")
  const inMigrationDir = dir.endsWith("/migrations") || dir.endsWith("/migrations-pg")
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`
    if (!entry.isDirectory()) return inMigrationDir && entry.isFile() && entry.name.endsWith(".sql") ? [path] : []
    if (inPackageDb) return migrationFiles(path)
    if (inPackageSchema) return entry.name === "migrations-pg" ? migrationFiles(path) : []
    return inMigrationDir ? migrationFiles(path) : []
  })
}

/** Generic field names are rejected in new DDL unless their exact legacy table/column is reviewed above. */
function genericColumnsInMigration(path: string, source: string): string[] {
  const violations: string[] = []
  const tablePattern = /create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?(?:"?([a-z_][a-z0-9_]*)"?\\.)?"?([a-z_][a-z0-9_]*)"?\\s*\\(([\\s\\S]*?)\\);/giu
  for (const match of source.matchAll(tablePattern)) {
    const schema = match[1] ?? "public"
    const table = match[2]
    const body = match[3] ?? ""
    for (const line of body.split("\\n")) {
      const column = /^\\s*"?([a-z_][a-z0-9_]*)"?\\s+/iu.exec(line)?.[1]
      if (column !== undefined && GENERIC_COLUMN.test(column) && !STRUCTURED_COLUMN_EXCEPTIONS.has(`${schema}.${table}.${column}`))
        violations.push(`${path}: ${schema}.${table}.${column}`)
    }
  }
  const alterPattern = /alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:"?([a-z_][a-z0-9_]*)"?\\.)?"?([a-z_][a-z0-9_]*)"?[^;]{0,300}?add\\s+column\\s+(?:if\\s+not\\s+exists\\s+)?"?([a-z_][a-z0-9_]*)"?/giu
  for (const match of source.matchAll(alterPattern)) {
    const schema = match[1] ?? "public"
    const table = match[2]
    const column = match[3]
    if (GENERIC_COLUMN.test(column) && !STRUCTURED_COLUMN_EXCEPTIONS.has(`${schema}.${table}.${column}`))
      violations.push(`${path}: ${schema}.${table}.${column}`)
  }
  return violations
}

test("database migrations use domain-specific columns instead of generic catch-all fields", () => {
  const violations = MIGRATION_ROOTS.flatMap((root) =>
    migrationFiles(root).flatMap((path) => genericColumnsInMigration(path, read(path))),
  )
  assert.deepEqual(violations, [], "give each field a domain name; document a narrowly scoped raw/technical exception only when necessary")
})
