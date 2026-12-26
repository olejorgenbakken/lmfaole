import assert from "node:assert/strict"
import { test } from "node:test"
import { commitsQuery, isRepoName, parseCalendar, parseGraphqlCommits, parseRepos, parseRestCommit, parseSearch, yearOfRun } from "./github.ts"
import { fixture, fixtureObjects } from "./testing.ts"

const at = (iso: string) => Date.parse(iso) / 1000

test("a private repository is dropped from the list", () => {
  const repos = fixtureObjects("github-repos.json")
  const parsed = parseRepos([...repos, { ...repos[0], full_name: "lmfaole/secret", private: true }])
  assert.deepEqual(
    parsed.map((r) => r.fullName),
    ["lmfaole/lmfaole", "lmfaole/podkast", "lmfaole/medier"],
  )
  assert.equal(parsed[0]?.language, "TypeScript")
  assert.equal(parsed[0]?.pushedAt, at("2026-11-25T13:45:14Z"))
})

test("a search item is a pull request when it has one, merged when that was merged", () => {
  const { items, total, incomplete } = parseSearch(fixture("github-search.json"))
  assert.equal(total, 3)
  assert.equal(incomplete, false)
  assert.deepEqual(
    items.map((i) => [i.id, i.kind, i.repo, i.number, i.state, i.merged, i.closedAt]),
    [
      [6605995157, "pr", "fremtind/jokul", 6888, "open", false, null],
      [6604251693, "pr", "fremtind/jokul", 6886, "closed", true, at("2026-11-25T12:18:06Z")],
      [6605452255, "issue", "fremtind/jokul", 6887, "open", false, null],
    ],
  )
})

test("the calendar keeps the days with contributions, and an error is not an empty calendar", () => {
  assert.deepEqual(parseCalendar(fixture("github-calendar.json")), [
    { day: "2024-01-02", contributions: 3 },
    { day: "2024-01-08", contributions: 2 },
  ])
  assert.throws(() => parseCalendar({ data: null, errors: [{ type: "RATE_LIMITED", message: "slow down" }] }), /slow down/)
})

test("a project commit needs a public repository: private, missing and commitless ones have none", () => {
  const repos = ["fremtind/jokul", "lmfaole/hemmelig", "navikt/aksel", "slettet/gone"]
  const found = parseGraphqlCommits(repos, fixture("github-graphql-commits.json"))
  assert.deepEqual(found.get("fremtind/jokul"), {
    repo: "fremtind/jokul",
    sha: "5f1fb0a4a1c00fd13f64745f899eff4978f86ddc",
    message: "Ikon label og tekstendringer (#1798)",
    committedAt: at("2023-02-09T13:29:23Z"),
  })
  assert.deepEqual([...found.values()].slice(1), [null, null, null])
  assert.throws(() => parseGraphqlCommits(repos, { data: null, errors: [{ type: "FORBIDDEN", message: "no" }] }), /no/)
})

test("a REST commit is its message's first line", () => {
  const commit = parseRestCommit("fremtind/jokul", fixture("github-commits.json"))
  assert.equal(commit?.message, "fix(portal): sett maksbredde på innhold i artikler")
  assert.equal(commit?.committedAt, at("2026-11-24T13:27:49Z"))
  assert.equal(parseRestCommit("fremtind/jokul", []), null)
})

test("only owner/name goes into a query", () => {
  assert.ok(isRepoName("navikt/mangfold-i-mai"))
  assert.ok(isRepoName("lmfaole/lmfaole.party"))
  for (const bad of ["navikt", "a/b/c", "../x", "a/.git", 'a/b") { x', "a/b c", ""]) assert.equal(isRepoName(bad), false, bad)
  assert.throws(() => commitsQuery(['a/b") { x']))
  assert.match(commitsQuery(["fremtind/jokul"]), /r0: repository\(owner: "fremtind", name: "jokul"\)/)
})

test("every year from the first comes round in turn", () => {
  const sixHours = 6 * 3_600_000
  const start = Date.UTC(2026, 5, 1)
  const years = new Set(Array.from({ length: 9 }, (_, i) => yearOfRun(2018, start + i * sixHours)))
  assert.deepEqual(
    [...years].toSorted((a, b) => a - b),
    [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
  )
  assert.equal(yearOfRun(2026, start), 2026)
})
