/** The repository's folder structure, as a check: where each kind of workspace keeps its files (`LAYOUTS`), how a file is named, that every
 *  lib file has its test beside it, and that imports go one way (`lib` ← `components` ← `layouts` ← `pages`, never into another workspace by a
 *  relative path). Every function here is pure over the list of files and a reader of their text, so `structure.test.ts` runs it on made-up
 *  trees and then on the repository itself; a problem says where the file belongs, not only that it is wrong.
 *
 *  The layouts follow the frameworks' own: Astro's (`src/pages`, `components`, `layouts`, `lib`, `content`), and a folder per component in
 *  the design system, as Primer, Carbon and GOV.UK Frontend keep theirs. */
import { posix } from "node:path"

export interface Problem {
  path: string
  problem: string
}

export type Read = (path: string) => string

interface Layout {
  /** What the layout is, said in a problem: where a file of this kind of workspace may go. */
  says: string
  /** The paths, relative to the workspace, a file may have. */
  allowed: RegExp[]
}

const ROOT_FILE = /^[^/]+$/u
const DOTFOLDER = /^\.claude\//u
const SCRIPTS = /^scripts\/[^/]+$/u
const PUBLIC = /^public\//u
/** A file at the top of an Astro app's `src/`: Astro's own and the app's checks of itself. */
const ASTRO_SRC_FILE = /^src\/(?:env\.d|middleware|content\.config|[\da-z-]+\.d|[\da-z-]+\.test)\.ts$/u

const ASTRO: Layout = {
  says:
    "an Astro app keeps src/pages (the routes), src/components (flat), src/layouts (a whole-page frame, flat), src/lib (flat, a test beside each), " +
    "src/content (a collection), src/data (checked-in data), src/integrations (flat), public/ and scripts/",
  allowed: [
    ROOT_FILE,
    DOTFOLDER,
    SCRIPTS,
    PUBLIC,
    ASTRO_SRC_FILE,
    /^src\/pages\//u,
    /^src\/content\//u,
    /^src\/(?:components|layouts|lib|data|integrations)\/[^/]+$/u,
  ],
}

/** What a workspace keeps besides its kind's layout, each with why. */
const EXTRA: Record<string, RegExp[]> = {
  // The talks themselves, the PowerPoint template and the skills for writing a talk: what presentasjoner is made of, not code.
  "apps/presentasjoner": [/^content\//u, /^maler\/[^/]+$/u, /^skills\//u],
  // The Supabase CLI config and migrations are owned by the festival app's separate catalogue database.
  "apps/festivaler": [/^supabase\/config\.toml$/u, /^supabase\/migrations\/\d{14}_[\da-z_-]+\.sql$/u],
}

const LAYOUTS: Record<string, Layout> = {
  astro: ASTRO,
  worker: {
    says: "a Worker keeps src/ (flat: worker.ts and the work, a test beside each; src/fixtures/), migrations/ and scripts/",
    allowed: [ROOT_FILE, SCRIPTS, /^src\/(?:fixtures\/)?[^/]+$/u, /^migrations\//u],
  },
  // The scheduled jobs on Vercel: api/ is Vercel's entry points (one file per cron), src/ the work a folder per job (flat, a test
  // beside each) with the shared handler/env at its top, supabase/ the migrations this app owns, scripts/ what is run by hand.
  jobs: {
    says: "the jobs keep api/ (Vercel's entry points, flat), src/ (a folder per job, flat, a test beside each; the activity job's D1 migrations as test fixtures), supabase/migrations/ and scripts/",
    allowed: [
      ROOT_FILE,
      SCRIPTS,
      /^api\/[^/]+$/u,
      /^src\/[^/]+$/u,
      /^src\/[\da-z-]+\/(?:fixtures\/)?[^/]+$/u,
      /^src\/activity\/migrations\/[\da-z-]+\/[^/]+$/u,
      /^supabase\/migrations\/[^/]+$/u,
    ],
  },
  designsystem: {
    says:
      "the design system keeps a folder per component (src/components/<name>/: <name>.tsx, its tests, its stories and their __screenshots__), " +
      "src/components/internal/ and ui/ (flat), src/lib/ and src/rules/ (flat), src/*.css and its own tests in src/, stories/ (what is not one component), " +
      ".storybook/ and scripts/",
    allowed: [
      ROOT_FILE,
      DOTFOLDER,
      SCRIPTS,
      /^\.storybook\/[^/]+$/u,
      /^stories\//u,
      /^src\/(?:lib\/|rules\/|components\/internal\/|components\/ui\/)?[^/]+$/u,
      /^src\/components\/(?<name>[\da-z-]+)\/(?:\k<name>\.tsx|\k<name>\.test\.tsx?|[\da-z-]+\.stories\.tsx|__screenshots__\/.+)$/u,
    ],
  },
  package: {
    says: "a shared package keeps src/ (flat, a test beside each) and assets/",
    allowed: [ROOT_FILE, DOTFOLDER, /^src\/[^/]+$/u, /^assets\/[^/]+$/u],
  },
  // The one app that is not Astro: a private React SPA on Vercel with its data and login in Supabase, moved in as it was. Its layout
  // is Vite's and Supabase's, named here so a file still has a place it belongs.
  spa: {
    says:
      "the inventory SPA keeps src/ (app, screens/, hooks/, components/ui/, lib/ with a test beside each), tests/ (Playwright), " +
      "supabase/ (migrations, functions, queries, tests), docs/, .agents/skills/ and scripts/",
    allowed: [
      ROOT_FILE,
      SCRIPTS,
      PUBLIC,
      /^\.agents\/skills\//u,
      /^docs\/[^/]+$/u,
      /^tests\/[^/]+$/u,
      /^supabase\//u,
      /^src\/[^/]+$/u,
      /^src\/(?:screens|hooks|lib)\/[^/]+$/u,
      /^src\/components\/ui\/[^/]+$/u,
    ],
  },
  db: {
    says: "packages/db keeps a folder per database with its migrations/ (D1, <database>/migrations/<number>_<what>.sql) and, in the move to Supabase, its migrations-pg/ (<database>/migrations-pg/<timestamp>_<what>.sql)",
    allowed: [ROOT_FILE, /^[a-z]+\/migrations\/[^/]+$/u, /^[a-z]+\/migrations-pg\/\d{14}_[\da-z_]+\.sql$/u],
  },
}

/** The workspace a path is in (`apps/medier`), or undefined for the repository's own files. */
export function workspaceOf(path: string): string | undefined {
  const [group, name, ...rest] = path.split("/")
  return (group === "apps" || group === "packages" || group === "workers") && name !== undefined && rest.length > 0 ? `${group}/${name}` : undefined
}

/** The kind of a workspace, which says its layout. */
export function kindOf(workspace: string): string {
  const special: Record<string, string> = {
    "packages/designsystem": "designsystem",
    "packages/db": "db",
    "apps/inventory": "spa",
    "apps/jobs": "jobs",
  }
  if (special[workspace] !== undefined) return special[workspace]
  if (workspace.startsWith("apps/")) return "astro"
  return workspace.startsWith("workers/") ? "worker" : "package"
}

/** Where every file of a workspace may go, its kind's layout and what the workspace keeps besides. */
export function layoutProblems(files: readonly string[]): Problem[] {
  return files.flatMap((path) => {
    const workspace = workspaceOf(path)
    if (workspace === undefined) return []
    const layout = LAYOUTS[kindOf(workspace)] ?? ASTRO
    const inside = path.slice(workspace.length + 1)
    const allowed = [...layout.allowed, ...(EXTRA[workspace] ?? [])]
    return allowed.some((pattern) => pattern.test(inside)) ? [] : [{ path, problem: `not where it belongs: ${layout.says}` }]
  })
}

/** A name that is not kebab-case but is the name a tool or a language asks for. */
const NAMED_BY_OTHERS = [
  // A dotfile or a dotfolder: `.gitignore`, `.dev.vars.example`, `.storybook`.
  /^\.[\da-z-]+(?:\.[\da-z-]+)*$/u,
  // A route's parameter, Astro's: `[slug].astro`, `[file].html.ts`, `[...rest]`.
  /^\[(?:\.\.\.)?[a-z][\da-z-]*\](?:\.[\da-z]+)*$/u,
  // A document in capitals, as every tool looks for it: README.md, AGENTS.md, CLAUDE.md, SKILL.md.
  /^[A-Z]+(?:-[A-Za-z]+)*\.md$/u,
  // Wrangler's migrations: a number and the change, `0001_init.sql`, as `wrangler d1 migrations create` names them.
  /^\d{4}_[\da-z]+(?:_[\da-z]+)*\.sql$/u,
  // Supabase CLI migrations: a 14-digit timestamp followed by a snake_case change name.
  /^\d{14}_[\da-z]+(?:_[\da-z]+)*\.sql$/u,
  // Cloudflare's static files and the stories' pictures, named by the tools that read and write them.
  /^_headers$/u,
  /^__screenshots__$/u,
]
/** Python's modules are snake_case, and only that: a hyphen cannot be imported (PEP 8). */
const PYTHON = /^[\da-z]+(?:_[\da-z]+)*\.py$/u
const KEBAB = /^[\da-z]+(?:-[\da-z]+)*(?:\.[\da-z]+(?:-[\da-z]+)*)*$/u

/** Is this one segment of a path (a file's or a folder's name) named as the repository names things? */
export function wellNamed(segment: string): boolean {
  if (segment.endsWith(".py")) return PYTHON.test(segment)
  return KEBAB.test(segment) || NAMED_BY_OTHERS.some((pattern) => pattern.test(segment))
}

/** Every file and folder named in kebab-case, or as its tool asks; the stories' pictures are named by Vitest and not judged. */
export function nameProblems(files: readonly string[]): Problem[] {
  return files.flatMap((path) => {
    const judged = path.split("/__screenshots__/")[0] ?? path
    const bad = judged.split("/").filter((segment) => !wellNamed(segment))
    return bad.length === 0 ? [] : [{ path, problem: `${bad.join(", ")}: name it in kebab-case (album-sleeve.tsx, not AlbumSleeve.tsx)` }]
  })
}

/** The files that are a lib: the work of an app, a Worker or a package, each of which has its test beside it. */
const LIB = [
  /^apps\/[^/]+\/src\/lib\/[^/]+\.tsx?$/u,
  /^workers\/[^/]+\/src\/[^/]+\.ts$/u,
  /^apps\/jobs\/src\/(?:[\da-z-]+\/)?[^/]+\.ts$/u,
  /^packages\/(?:web|worker)\/src\/[^/]+\.ts$/u,
  /^packages\/designsystem\/src\/lib\/[^/]+\.tsx?$/u,
]
/** What needs no test of its own: the tests, the test helpers (`testing.ts`), declarations, and an entry (`worker.ts`, a job's `run.ts`), which only wires the work. */
const NO_TEST = /(?:\.test\.tsx?|\/testing\.ts|\.d\.ts|^workers\/[^/]+\/src\/worker\.ts|^apps\/jobs\/src\/[\da-z-]+\/run\.ts)$/u
/** A line that exports something that runs: a file without one exports only types, and a type has nothing to test. */
const RUNTIME_EXPORT = /^export (?!type\b|interface\b|declare\b)/mu

/** Does the file need a test beside it? */
export function needsTest(path: string, read: Read): boolean {
  if (!LIB.some((pattern) => pattern.test(path)) || NO_TEST.test(path)) return false
  return RUNTIME_EXPORT.test(read(path))
}

/** Every lib file has its test beside it: `music.ts` and `music.test.ts`. */
export function testProblems(files: readonly string[], read: Read): Problem[] {
  const present = new Set(files)
  return files.flatMap((path) => {
    if (!needsTest(path, read)) return []
    const base = path.replace(/\.tsx?$/u, "")
    const tested = [".test.ts", ".test.tsx"].some((ending) => present.has(`${base}${ending}`))
    return tested ? [] : [{ path, problem: `no test beside it: write ${posix.basename(base)}.test.ts` }]
  })
}

/** The relative specifiers a file imports: `from "./x"`, `import("./x")`, `import "./x.css"`. */
export function relativeImports(text: string): string[] {
  return [...text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](?<specifier>\.{1,2}\/[^"'?]*)/gu)].map((match) => match.groups?.["specifier"] ?? "")
}

const ENDINGS = ["", ".ts", ".tsx", ".astro", ".mjs", ".js", "/index.ts", "/index.tsx"]

/** The file a relative specifier names, among the files, or undefined: a specifier in a test's sample text names nothing. */
export function resolveImport(from: string, specifier: string, present: ReadonlySet<string>): string | undefined {
  const base = posix.normalize(posix.join(posix.dirname(from), specifier))
  return ENDINGS.map((ending) => `${base}${ending}`).find((candidate) => present.has(candidate))
}

/** A file's layer, from the bottom: what it may import is its own layer and those below it. */
const LAYERS: [RegExp, number, string][] = [
  [/^(?:apps\/[^/]+\/src\/|packages\/designsystem\/src\/)lib\//u, 0, "lib"],
  [/^(?:apps\/[^/]+\/src\/|packages\/designsystem\/src\/)components\//u, 1, "components"],
  [/^apps\/[^/]+\/src\/layouts\//u, 2, "layouts"],
  [/^apps\/[^/]+\/src\/pages\//u, 3, "pages"],
]

/** A file's layer and its name, or undefined for a file in none. */
export function layerOf(path: string): { rank: number; name: string } | undefined {
  const hit = LAYERS.find(([pattern]) => pattern.test(path))
  return hit === undefined ? undefined : { rank: hit[1], name: hit[2] }
}

/** What is wrong with one import, or undefined: into another workspace by a relative path, or up the layers. */
export function importProblem(from: string, target: string): string | undefined {
  if (workspaceOf(from) !== workspaceOf(target)) return `imports ${target} by a relative path: import another workspace by its package name`
  const own = layerOf(from)
  const theirs = layerOf(target)
  if (own === undefined || theirs === undefined || theirs.rank <= own.rank) return undefined
  return `imports ${target}: ${own.name} never imports from ${theirs.name} (lib ← components ← layouts ← pages); move what both need down`
}

const CODE = /\.(?:tsx?|mts|mjs|astro|mdx)$/u

/** Imports go one way, and stay in their workspace. */
export function importProblems(files: readonly string[], read: Read): Problem[] {
  const present = new Set(files)
  return files
    .filter((path) => CODE.test(path))
    .flatMap((path) =>
      relativeImports(read(path)).flatMap((specifier) => {
        const target = resolveImport(path, specifier, present)
        const problem = target === undefined ? undefined : importProblem(path, target)
        return problem === undefined ? [] : [{ path, problem }]
      }),
    )
}

/** Every problem of the structure, in the order a reader fixes them: names, places, tests, imports. */
export function structureProblems(files: readonly string[], read: Read): Problem[] {
  return [...nameProblems(files), ...layoutProblems(files), ...testProblems(files, read), ...importProblems(files, read)]
}
