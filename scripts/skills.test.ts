/**
 * The repository's own skills (`.claude/skills/lmfaole-*`) are the instructions for designing, building and reviewing a change here, so they must not
 * rot: a skill that sends a reader to a file, an npm script or a sibling skill that is gone is worse than no skill. Each has a valid header saying when
 * to use it, and every path, script and skill it names exists. The design system's own skills are checked by `packages/designsystem/src/skills.test.ts`.
 */
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { field, isFields, list, text } from "@lmfaole/worker/json"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const SKILLS = join(ROOT, ".claude/skills")
const DESIGNSYSTEM_SKILLS = join(ROOT, "packages/designsystem/.claude/skills")
/** Where a path a skill names may start, so a word with a slash in it (`lmfaole.party/cv`, `max-age=0`) is not taken for a file. */
const DIRECTORIES = ["apps/", "packages/", "scripts/", ".github/", ".claude/"]

const skills = readdirSync(SKILLS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .toSorted()
const read = (name: string): string => readFileSync(join(SKILLS, name, "SKILL.md"), "utf8")

const manifest = (dir: string): unknown => JSON.parse(readFileSync(join(ROOT, dir, "package.json"), "utf8"))
/** The names of a package.json's npm scripts. */
const scriptsOf = (dir: string): string[] => {
  const found = field(manifest(dir), "scripts")
  return isFields(found) ? Object.keys(found) : []
}

/** Every npm script of the repository: the root's and every workspace's. */
const scripts = new Set<string>(scriptsOf("."))
for (const pattern of list(field(manifest("."), "workspaces"))) {
  const parent = (text(pattern) ?? "").replace(/\/\*$/u, "")
  const dirs = readdirSync(join(ROOT, parent)).filter((name) => existsSync(join(ROOT, parent, name, "package.json")))
  for (const name of dirs) for (const script of scriptsOf(`${parent}/${name}`)) scripts.add(script)
}

/** What is written in backticks in a skill, with the punctuation a sentence leaves on the end taken off. */
const quoted = (source: string): string[] => [...source.matchAll(/`([^`\n]+)`/gu)].map((match) => (match[1] ?? "").replace(/[.,;:)]+$/u, ""))

test("there are skills for designing, building and reviewing a change", () => {
  assert.deepEqual(skills, ["lmfaole-design", "lmfaole-implement", "lmfaole-review", "lmfaole-taste"])
})

test("each skill has a header with its name and a description that says when to use it", () => {
  for (const name of skills) {
    const header = /^---\nname: (.+)\ndescription: (.+)\n---\n/u.exec(read(name))
    assert.ok(header !== null, `${name}: a header with name and description`)
    assert.equal(header[1], name, `${name}: the name is the folder's`)
    const description = header[2] ?? ""
    assert.match(description, /^Use (?:when|after)\b/u, `${name}: the description starts with when to use it`)
    assert.ok(description.length >= 60 && description.length <= 1200, `${name}: a description of a sensible length (${description.length})`)
  }
})

test("every file a skill names is in the repository", () => {
  const missing: string[] = []
  for (const name of skills) {
    for (const path of quoted(read(name))) {
      // A pattern (`packages/web/src/*.ts`) or a stand-in for a name (`apps/<name>`) names no one file.
      if (!DIRECTORIES.some((directory) => path.startsWith(directory)) || /[*<>\s…]/u.test(path)) continue
      if (!existsSync(join(ROOT, path))) missing.push(`${name}: ${path}`)
    }
  }
  assert.deepEqual([...new Set(missing)].toSorted(), [], "a skill names a file that is not there: fix the path, or the file is gone")
})

test("every npm script a skill names is in a package.json", () => {
  const missing: string[] = []
  for (const name of skills) {
    for (const match of read(name).matchAll(/npm run ([a-z][\w:-]*)/gu)) {
      const script = match[1] ?? ""
      if (!scripts.has(script)) missing.push(`${name}: npm run ${script}`)
    }
  }
  assert.deepEqual([...new Set(missing)].toSorted(), [], "a skill names an npm script that no package.json has")
})

test("each skill points to the others it relies on, and those exist", () => {
  const designsystem = readdirSync(DESIGNSYSTEM_SKILLS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
  const all = [...skills, ...designsystem]
  for (const name of skills) {
    const pointers = [...read(name).matchAll(/\*\*((?:lmfaole|designsystem)-[a-z]+)\*\*/gu)].map((match) => match[1] ?? "")
    for (const pointer of pointers) assert.ok(all.includes(pointer), `${name} points to ${pointer}, which does not exist`)
    assert.ok(pointers.length > 0, `${name} points to no other skill`)
  }
})
