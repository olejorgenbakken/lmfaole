// What every workspace of the repository keeps to, so the shared setup (README «Shared setup») stays shared: each has `test` and `typecheck`, its
// tsconfig reaches the shared strictness (`@lmfaole/worker/tsconfig.base.json`), a dependency named by more than one has the same range in each, each
// `wrangler.jsonc` is as `@lmfaole/worker/conventions` says, and every workflow that deploys does it through the shared ones (`astro-app.yml` for an app; the jobs deploy through Vercel's git integration, so they have no deploy script). `KNOWN` holds what does not yet, each with why: it must stay exactly so, so a fix fails here until its line goes.
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { basename, dirname, join, relative } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { parseJsonc, workerProblems, wranglerProblems } from "@lmfaole/worker/conventions"
import { field, isFields, list, text } from "@lmfaole/worker/json"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const BASE = "packages/worker/tsconfig.base.json"
const REUSABLE = ["astro-app.yml"]

/** What does not keep to the conventions yet, by what it is. */
interface Known {
  readonly tsconfigs: readonly string[]
  readonly looser: Readonly<Record<string, readonly string[]>>
  readonly ranges: Readonly<Record<string, readonly string[]>>
  readonly wrangler: Readonly<Record<string, readonly string[]>>
  readonly workflows: Readonly<Record<string, string>>
}

const KNOWN: Known = {
  tsconfigs: [],
  looser: {
    // Still to do: 17 errors in the design system's components with it (an optional prop given `undefined`).
    "packages/designsystem/tsconfig.json": ["exactOptionalPropertyTypes"],
  },
  ranges: {
    // The design system type-checks with TypeScript 6 (`@typescript/typescript6`), which Storybook's and Vite's tooling read.
    typescript: ["packages/designsystem"],
  },
  wrangler: {},
  workflows: {},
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
  assert.deepEqual(looser, KNOWN.tsconfigs, "these do not extend @lmfaole/worker/tsconfig.base.json (or what extends it)")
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

/** An app's base: Astro's `base`, Next.js's `basePath`; none is the origin's root. */
function appBase(dir: string): string {
  const site = ["astro.config.ts", "next.config.ts", "next.config.mjs"].find((file) => existsSync(join(ROOT, dir, file)))
  if (site === undefined) return `/${basename(dir)}`
  return /\bbase(?:Path)?: ['"]([^'"]*)['"]/u.exec(read(`${dir}/${site}`))?.[1] ?? ""
}

test("every wrangler.jsonc is as the conventions say", () => {
  for (const dir of workspaces.filter((workspace) => existsSync(join(ROOT, workspace, "wrangler.jsonc")))) {
    const config = parseJsonc(read(`${dir}/wrangler.jsonc`))
    assert.ok(isFields(config), `${dir}/wrangler.jsonc is an object`)
    const problems = dir.startsWith("workers/") ? workerProblems(config, basename(dir)) : wranglerProblems(config, appBase(dir))
    assert.deepEqual(problems, KNOWN.wrangler[dir] ?? [], `${dir}/wrangler.jsonc`)
  }
})

/** What a workflow deploys through astro-app.yml or worker.yml, or (for one in `KNOWN`) with its own steps; none where it deploys nothing. */
function deploys(file: string): string | undefined {
  const source = read(`.github/workflows/${file}`)
  const call = /uses: \.\/\.github\/workflows\/astro-app\.yml\s+with:\s+app: (\S+)/u.exec(source)
  if (call?.[1] !== undefined) return call[1]
  if (!/wrangler deploy|npm run deploy/u.test(source)) return undefined
  assert.ok(file in KNOWN.workflows, `${file} deploys with its own steps`)
  return KNOWN.workflows[file] ?? ""
}

test("every workflow that deploys does it through astro-app.yml, and every app with a deploy script is deployed by one", () => {
  const workflows = readdirSync(join(ROOT, ".github/workflows")).filter((file) => file.endsWith(".yml") && !REUSABLE.includes(file))
  const deployed = new Set(workflows.map((file) => deploys(file)).filter((dir) => dir !== undefined))
  for (const dir of workspaces.filter((workspace) => /^(?:apps|workers)\//u.test(workspace) && "deploy" in strings(workspace, "scripts")))
    assert.ok(deployed.has(dir), `${dir} is deployed by no workflow`)
  for (const [file, dir] of Object.entries(KNOWN.workflows))
    assert.ok(deployed.has(dir) && workflows.includes(file), `${file} (KNOWN) is gone or no longer deploys`)
})
