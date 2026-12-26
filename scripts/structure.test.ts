// The folder structure (structure.ts) on made-up trees, each rule once, and then on the repository itself: every file that is checked in, or
// would be, keeps to it. A problem here says where the file belongs.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, test } from "node:test"
import { fileURLToPath } from "node:url"

import {
  importProblem,
  importProblems,
  kindOf,
  layoutProblems,
  nameProblems,
  needsTest,
  relativeImports,
  resolveImport,
  structureProblems,
  testProblems,
  wellNamed,
  workspaceOf,
} from "./structure.ts"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const paths = (problems: { path: string }[]): string[] => problems.map(({ path }) => path)
const texts =
  (files: Record<string, string>) =>
  (path: string): string =>
    files[path] ?? ""

describe("workspaces and their kinds", () => {
  test("a file is in the workspace of its first two folders, and the repository's own files in none", () => {
    assert.equal(workspaceOf("apps/medier/src/lib/media.ts"), "apps/medier")
    assert.equal(workspaceOf("apps/jobs/package.json"), "apps/jobs")
    assert.equal(workspaceOf("scripts/structure.ts"), undefined)
    assert.equal(workspaceOf("apps/README.md"), undefined)
  })

  test("each workspace has the kind its framework says", () => {
    assert.equal(kindOf("apps/cv"), "astro")
    assert.equal(kindOf("apps/jobs"), "jobs")
    assert.equal(kindOf("apps/inventory"), "spa")
    assert.equal(kindOf("packages/designsystem"), "designsystem")
    assert.equal(kindOf("packages/db"), "db")
    assert.equal(kindOf("packages/web"), "package")
  })
})

describe("layouts", () => {
  test("an Astro app keeps Astro's folders, flat but for its pages and content", () => {
    const good = [
      "apps/cv/astro.config.ts",
      "apps/cv/src/middleware.ts",
      "apps/cv/src/headers.test.ts",
      "apps/cv/src/pages/[slug]/index.astro",
      "apps/cv/src/components/work.tsx",
      "apps/cv/src/layouts/page.astro",
      "apps/cv/src/lib/stored.ts",
      "apps/cv/src/content/guides/a/b.mdx",
      "apps/cv/vercel.json",
      "apps/cv/public/favicon.ico",
    ]
    assert.deepEqual(layoutProblems(good), [])
    const bad = ["apps/cv/src/views/work.tsx", "apps/cv/src/components/cards/card.tsx", "apps/cv/src/helpers.ts", "apps/cv/styles/site.css"]
    assert.deepEqual(paths(layoutProblems(bad)), bad)
    assert.match(layoutProblems(bad)[0]?.problem ?? "", /src\/components \(flat\)/u)
  })

  test("what one workspace keeps besides its layout is its own", () => {
    assert.deepEqual(layoutProblems(["apps/presentasjoner/content/2026-talk/presentasjon.json"]), [])
    assert.equal(layoutProblems(["apps/cv/content/2026-talk/presentasjon.json"]).length, 1)
    assert.deepEqual(
      layoutProblems([
        "apps/festivaler/supabase/config.toml",
        "apps/festivaler/supabase/migrations/20261226103155_create_festival_catalogue_and_seed_2027.sql",
      ]),
      [],
    )
    assert.equal(layoutProblems(["apps/festivaler/supabase/seed.json"]).length, 1)
  })

  test("the jobs keep api/ entry points and a folder per job in src/", () => {
    const good = [
      "apps/jobs/api/activity.ts",
      "apps/jobs/src/handler.ts",
      "apps/jobs/src/activity/steam.ts",
      "apps/jobs/src/activity/fixtures/github-repos.json",
      "apps/jobs/supabase/migrations/20261226120000_jobs_state.sql",
      "apps/jobs/scripts/backfill.ts",
    ]
    assert.deepEqual(layoutProblems(good), [])
    assert.equal(layoutProblems(["apps/jobs/src/activity/deep/steam.ts"]).length, 1)
  })

  test("the design system keeps a folder per component, with only its own files in it", () => {
    const good = [
      "packages/designsystem/src/components/list/list.tsx",
      "packages/designsystem/src/components/list/list.test.ts",
      "packages/designsystem/src/components/layout/stack.stories.tsx",
      "packages/designsystem/src/components/list/__screenshots__/list.stories.tsx/default.png",
      "packages/designsystem/src/components/ui/table.tsx",
      "packages/designsystem/src/lib/units.ts",
      "packages/designsystem/src/theme.css",
      "packages/designsystem/stories/foundations/tokens/colors.stories.tsx",
    ]
    assert.deepEqual(layoutProblems(good), [])
    const bad = [
      "packages/designsystem/src/components/list/helpers.ts",
      "packages/designsystem/src/components/list/parts/row.tsx",
      "packages/designsystem/src/lib/charts/rows.ts",
    ]
    assert.deepEqual(paths(layoutProblems(bad)), bad)
  })

  test("the repository's own files are not a workspace's, and not judged by one", () => {
    assert.deepEqual(layoutProblems(["scripts/structure.ts", ".github/workflows/check.yml", "README.md"]), [])
  })
})

describe("names", () => {
  test("kebab-case, or the name a tool or a language asks for", () => {
    for (const name of ["album-sleeve.tsx", "page-cache.test.ts", "sw.js", ".env.example", "[slug].astro", "[file].html.ts", "README.md", "README-mal.md"]) {
      assert.ok(wellNamed(name), name)
    }
    for (const name of ["deck_outline.py", "0002_dump_history.sql", "20261226103155_create_festival_catalogue_and_seed_2027.sql", "__screenshots__"]) {
      assert.ok(wellNamed(name), name)
    }
    for (const name of ["AlbumSleeve.tsx", "chart_time.png", "Overview.mdx", "_data.ts", "Notes.md", "deck-outline.py"]) {
      assert.ok(!wellNamed(name), name)
    }
  })

  test("every folder of a path is judged, but not the stories' pictures, which Vitest names", () => {
    assert.deepEqual(paths(nameProblems(["apps/cv/src/Views/work.tsx", "apps/cv/src/views/work.tsx"])), ["apps/cv/src/Views/work.tsx"])
    assert.deepEqual(nameProblems(["packages/designsystem/src/components/list/__screenshots__/list.stories.tsx/Default Story-1.png"]), [])
    assert.match(nameProblems(["apps/cv/src/components/Work.tsx"])[0]?.problem ?? "", /^Work\.tsx: /u)
  })
})

describe("a test beside every lib file", () => {
  const files: Record<string, string> = {
    "apps/medier/src/lib/media.ts": "export const MEDIA = []",
    "apps/medier/src/lib/media.test.ts": "",
    "apps/medier/src/lib/when.ts": "export function when() {}",
    "apps/medier/src/lib/types.ts": "export type A = string\nexport interface B {}\n",
    "apps/medier/src/lib/testing.ts": "export function fake() {}",
    "apps/medier/src/env.d.ts": "export {}",
    "apps/medier/src/lib/sky.ts": "export { sky } from './x'",
    "apps/jobs/src/activity/run.ts": "export async function run() {}",
    "apps/jobs/src/activity/steam.ts": "export async function steam() {}",
    "apps/jobs/src/activity/steam.test.ts": "",
    "packages/designsystem/src/lib/units.tsx": "export const units = 1",
    "packages/designsystem/src/lib/units.test.tsx": "",
    "apps/medier/src/components/head.tsx": "export function Head() {}",
  }

  test("a file that exports what runs needs one; tests, test helpers, declarations, types and a job's entry does not", () => {
    const read = texts(files)
    const need = Object.keys(files).filter((path) => needsTest(path, read))
    assert.deepEqual(need, [
      "apps/medier/src/lib/media.ts",
      "apps/medier/src/lib/when.ts",
      "apps/medier/src/lib/sky.ts",
      "apps/jobs/src/activity/steam.ts",
      "packages/designsystem/src/lib/units.tsx",
    ])
  })

  test("the test is the file's own name with .test, as .ts or .tsx", () => {
    const problems = testProblems(Object.keys(files), texts(files))
    assert.deepEqual(paths(problems), ["apps/medier/src/lib/when.ts", "apps/medier/src/lib/sky.ts"])
    assert.match(problems[0]?.problem ?? "", /write when\.test\.ts/u)
  })
})

describe("imports one way", () => {
  test("the relative specifiers of every form of import are read, without a query", () => {
    const text = `import a from "./a"\nimport { b } from '../lib/b.ts'\nexport * from "./c"\nconst d = import("./d")\nimport "./e.css"\nimport css from "./f.css?inline"\nimport x from "react"`
    assert.deepEqual(relativeImports(text), ["./a", "../lib/b.ts", "./c", "./d", "./e.css", "./f.css"])
  })

  test("a specifier names a file with or without its ending, or an index, or nothing", () => {
    const present = new Set(["apps/cv/src/lib/stored.ts", "apps/cv/src/components/work.tsx", "apps/cv/src/layouts/page.astro", "apps/cv/src/lib/x/index.ts"])
    assert.equal(resolveImport("apps/cv/src/pages/index.astro", "../lib/stored", present), "apps/cv/src/lib/stored.ts")
    assert.equal(resolveImport("apps/cv/src/pages/index.astro", "../components/work.tsx", present), "apps/cv/src/components/work.tsx")
    assert.equal(resolveImport("apps/cv/src/pages/index.astro", "../layouts/page.astro", present), "apps/cv/src/layouts/page.astro")
    assert.equal(resolveImport("apps/cv/src/pages/index.astro", "../lib/x", present), "apps/cv/src/lib/x/index.ts")
    assert.equal(resolveImport("apps/cv/src/pages/index.astro", "../../../src/components/button", present), undefined)
  })

  test("lib ← components ← layouts ← pages, in an app and in the design system", () => {
    assert.equal(importProblem("apps/cv/src/pages/index.astro", "apps/cv/src/lib/stored.ts"), undefined)
    assert.equal(importProblem("apps/cv/src/layouts/page.astro", "apps/cv/src/components/nav.tsx"), undefined)
    assert.equal(importProblem("apps/cv/src/lib/a.ts", "apps/cv/src/lib/b.ts"), undefined)
    assert.equal(importProblem("apps/cv/src/pages/index.astro", "apps/cv/src/components/work.tsx"), undefined)
    assert.match(importProblem("apps/cv/src/lib/stored.ts", "apps/cv/src/components/work.tsx") ?? "", /lib never imports from components/u)
    assert.match(importProblem("apps/cv/src/components/work.tsx", "apps/cv/src/layouts/page.astro") ?? "", /components never imports from layouts/u)
    assert.match(importProblem("apps/cv/src/components/work.tsx", "apps/cv/src/pages/index.astro") ?? "", /components never imports from pages/u)
    assert.match(
      importProblem("packages/designsystem/src/lib/rows.ts", "packages/designsystem/src/components/chart-frame/chart-frame.tsx") ?? "",
      /lib never imports from components/u,
    )
  })

  test("another workspace is imported by its package name, never by a relative path", () => {
    assert.match(importProblem("apps/cv/src/lib/a.ts", "packages/web/src/d1.ts") ?? "", /by its package name/u)
    assert.match(importProblem("scripts/new-app.ts", "packages/worker/src/env.ts") ?? "", /by its package name/u)
    assert.equal(importProblem("scripts/new-app.ts", "scripts/print.ts"), undefined)
  })

  test("only the imports that name a file are judged", () => {
    const files = {
      "apps/cv/src/lib/a.ts": `import { W } from "../components/w"\nimport { X } from "../components/missing"`,
      "apps/cv/src/components/w.tsx": "",
    }
    assert.deepEqual(paths(importProblems(Object.keys(files), texts(files))), ["apps/cv/src/lib/a.ts"])
  })
})

test("the repository keeps to its structure", () => {
  // What is checked in and what would be (untracked, not ignored), as it is on disk now.
  const listed = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" })
  const files = listed.split("\n").filter((path) => path !== "" && existsSync(join(ROOT, path)))
  const problems = structureProblems(files, (path) => readFileSync(join(ROOT, path), "utf8"))
  assert.deepEqual(
    problems.map(({ path, problem }) => `${path}: ${problem}`),
    [],
  )
})
