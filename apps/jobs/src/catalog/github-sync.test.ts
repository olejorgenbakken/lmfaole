// A run of the GitHub sync against GitHub as the fixtures have it and the real `site` migrations: what is written, what is deleted only when GitHub's
// list came whole, what a failed step or a rate limit leaves as it was, and that a second run writes nothing. Reading GitHub's answers is github.test.ts.
import assert from "node:assert/strict"
import { test } from "node:test"

import { yearOfRun } from "./github.ts"
import { syncGithub } from "./github-sync.ts"
import { type Call, database, fakeFetch, fixture, fixtureObjects } from "./testing.ts"

const empty = { total_count: 0, incomplete_results: false, items: [] }
const graphql = (call: Call, word: string) => call.url.endsWith("/graphql") && call.body?.query.includes(word) === true

/** GitHub as the fixtures have it; the year the run refreshes has one item, made in that year. */
function github(year: number) {
  const old = {
    ...fixtureObjects("github-search.json", "items")[2],
    id: 1,
    number: 1,
    title: "old",
    created_at: `${year}-03-01T00:00:00Z`,
    state: "closed",
    closed_at: `${year}-03-02T00:00:00Z`,
  }
  return fakeFetch([
    [(c) => c.url.includes("/users/lmfaole/repos"), () => fixture("github-repos.json")],
    [(c) => c.url.includes("/search/issues") && c.url.includes("updated%3A%3E%3D"), () => fixture("github-search.json")],
    [(c) => c.url.includes("/search/issues") && c.url.includes(`created%3A${year}`), () => ({ total_count: 1, incomplete_results: false, items: [old] })],
    [(c) => c.url.includes("/search/issues"), () => empty],
    [(c) => graphql(c, "contributionsCollection"), () => fixture("github-calendar.json")],
    [(c) => graphql(c, "user(login: $login) { id }"), () => ({ data: { user: { id: "MDQ6VXNlcjM3OTQwMDQ4" } } })],
    [(c) => graphql(c, "history"), () => fixture("github-graphql-commits.json")],
    [(c) => c.url.includes("/repos/fremtind/jokul/commits"), () => fixture("github-commits.json")],
    [(c) => c.url.includes("/repos/navikt/aksel/commits"), () => []],
    [(c) => c.url.includes("/commits"), () => new Response("Not Found", { status: 404 })],
  ])
}

function site() {
  const { db, sqlite } = database("site")
  sqlite.exec(`INSERT INTO cv_project (id, stilling_id, aar, navn, repo) VALUES
    (1, 1, 2023, 'Jøkul', 'fremtind/jokul'), (2, 1, 2022, 'Hemmelig', 'lmfaole/hemmelig'), (3, 2, 2024, 'Aksel', 'navikt/aksel'), (4, 2, 2024, 'Borte', 'slettet/gone'),
    (5, 2, 2024, 'Uten', NULL), (6, 2, 2024, 'Rart', 'not a repo')`)
  return { db, sqlite }
}

const scheduledTime = Date.parse("2026-11-25T06:15:00Z")

test("a run copies GitHub into site, and a second run writes nothing", async () => {
  const year = yearOfRun(2018, scheduledTime)
  const { db, sqlite } = site()
  sqlite.exec(`INSERT INTO github_repos (full_name) VALUES ('lmfaole/slettet');
    INSERT INTO github_items (id, kind, repo, number, title, state, created_at) VALUES
      (2, 'pr', 'a/b', 2, 'gone from GitHub', 'closed', ${Date.UTC(year, 6, 1) / 1000}),
      (3, 'pr', 'a/b', 3, 'another year', 'closed', ${Date.UTC(year === 2018 ? 2019 : 2018, 6, 1) / 1000});
    INSERT INTO github_days VALUES ('2026-01-01', 4);
    INSERT INTO github_project_commits VALUES ('lmfaole/hemmelig', 'aaaa', 'secret', 1), ('lmfaole/fjernet', 'bbbb', 'old', 1)`)
  const { fetch, calls } = github(year)
  await syncGithub(db, { user: "lmfaole", firstYear: 2018, token: "t", fetch, scheduledTime, log: () => {} })

  assert.deepEqual(
    sqlite
      .prepare("SELECT full_name FROM github_repos ORDER BY full_name")
      .all()
      .map((r) => r.full_name),
    ["lmfaole/lmfaole", "lmfaole/medier", "lmfaole/podkast"],
  )
  assert.deepEqual(
    sqlite
      .prepare("SELECT id, kind, merged FROM github_items ORDER BY id")
      .all()
      .map((r) => [r.id, r.kind, r.merged]),
    [
      [1, "issue", 0],
      [3, "pr", 0],
      [6604251693, "pr", 1],
      [6605452255, "issue", 0],
      [6605995157, "pr", 0],
    ],
  )
  assert.deepEqual(
    sqlite
      .prepare("SELECT day, contributions FROM github_days ORDER BY day")
      .all()
      .map((r) => [r.day, r.contributions]),
    [
      ["2024-01-02", 3],
      ["2024-01-08", 2],
    ],
  )
  assert.deepEqual(
    sqlite
      .prepare("SELECT repo, sha FROM github_project_commits")
      .all()
      .map((r) => [r.repo, r.sha]),
    [["fremtind/jokul", "5f1fb0a4a1c00fd13f64745f899eff4978f86ddc"]],
  )
  assert.ok(calls.every((c) => c.headers.authorization === "Bearer t" && c.headers["user-agent"]?.startsWith("lmfaole-catalog")))
  assert.ok(calls.filter((c) => c.url.includes("/search/")).every((c) => decodeURIComponent(c.url).includes("author:lmfaole is:public ")))
  assert.ok(calls.length <= 12, `${calls.length} calls`)

  const again: string[] = []
  await syncGithub(db, {
    user: "lmfaole",
    firstYear: 2018,
    token: "t",
    fetch,
    scheduledTime,
    log: (m) => {
      again.push(m)
    },
  })
  assert.ok(
    again.every((m) => m.endsWith(" 0 rows")),
    again.join("\n"),
  )
})

test("without a token there is no calendar, commits come over REST, and a failed repository keeps its row", async () => {
  const year = yearOfRun(2018, scheduledTime)
  const { db, sqlite } = site()
  sqlite.exec(`INSERT INTO github_project_commits VALUES ('navikt/aksel', 'cccc', 'kept', 1)`)
  const { fetch: answers } = github(year)
  const { fetch, calls } = fakeFetch([
    [(c) => c.url.includes("/repos/navikt/aksel/commits"), () => new Response("boom", { status: 502 })],
    [() => true, (c) => answers(c.url, { headers: c.headers })],
  ])
  const logs: string[] = []
  await assert.rejects(
    syncGithub(db, {
      user: "lmfaole",
      firstYear: 2018,
      fetch,
      scheduledTime,
      log: (m) => {
        logs.push(m)
      },
    }),
    (error: AggregateError) => {
      assert.match(String(error.errors[0]), /no answer for navikt\/aksel/)
      return true
    },
  )
  assert.ok(logs.includes("github: calendar skipped: no GITHUB_TOKEN"))
  assert.ok(calls.every((c) => !c.url.endsWith("/graphql") && c.headers.authorization === undefined))
  assert.deepEqual(
    sqlite
      .prepare("SELECT repo, sha, message FROM github_project_commits ORDER BY repo")
      .all()
      .map((r) => [r.repo, r.sha, r.message]),
    [
      ["fremtind/jokul", "79ce0d3c69973b45fa534c717fdca59d61b77508", "fix(portal): sett maksbredde på innhold i artikler"],
      ["navikt/aksel", "cccc", "kept"],
    ],
  )
})

test("a rate limit says until when, and nothing is written", async () => {
  const { db, sqlite } = site()
  const reset = String(Date.parse("2026-11-25T07:00:00Z") / 1000)
  const { fetch } = fakeFetch([[() => true, () => new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset } })]])
  await assert.rejects(syncGithub(db, { user: "lmfaole", firstYear: 2018, fetch, scheduledTime, log: () => {} }), (error: AggregateError) => {
    assert.match(String(error.errors[0]), /rate limited on .* until 2026-11-25T07:00:00.000Z/)
    return true
  })
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM github_repos").get()?.n, 0)
})

test("a repository list that did not come whole deletes nothing, and the log says so", async () => {
  const { db, sqlite } = site()
  sqlite.exec(`INSERT INTO github_repos (full_name) VALUES ('lmfaole/slettet')`)
  const [repo] = fixtureObjects("github-repos.json")
  // A full page: there may be more than the one page this run may ask for.
  const page = Array.from({ length: 100 }, (_, i) => ({ ...repo, full_name: `lmfaole/r${i}` }))
  const { fetch: answers } = github(yearOfRun(2018, scheduledTime))
  const { fetch } = fakeFetch([
    [(c) => c.url.includes("/users/lmfaole/repos"), () => page],
    [() => true, (c) => answers(c.url, { headers: c.headers, ...(c.body === undefined ? {} : { method: "POST", body: JSON.stringify(c.body) }) })],
  ])
  const logs: string[] = []
  await syncGithub(db, {
    user: "lmfaole",
    firstYear: 2018,
    token: "t",
    fetch,
    scheduledTime,
    log: (m) => {
      logs.push(m)
    },
    repoPages: 1,
  })
  assert.ok(logs.includes("github: repos 100 (not all), 100 rows"), logs.join("\n"))
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM github_repos").get()?.n, 101)
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM github_repos WHERE full_name = 'lmfaole/slettet'").get()?.n, 1)
})

test("the calendar is this year's, and the refreshed year's too when that is another", async () => {
  const years = async (time: number) => {
    const { db } = site()
    const { fetch, calls } = github(yearOfRun(2018, time))
    await syncGithub(db, { user: "lmfaole", firstYear: 2018, token: "t", fetch, scheduledTime: time, log: () => {} })
    return calls.filter((c) => graphql(c, "contributionsCollection")).map((c) => c.body?.variables["from"])
  }
  assert.equal(yearOfRun(2018, scheduledTime), 2023)
  assert.deepEqual(await years(scheduledTime), ["2026-01-01T00:00:00Z", "2023-01-01T00:00:00Z"])
  const refreshingThisYear = scheduledTime + 18 * 3_600_000
  assert.equal(yearOfRun(2018, refreshingThisYear), 2026)
  assert.deepEqual(await years(refreshingThisYear), ["2026-01-01T00:00:00Z"])
})

test("a failed step does not stop the others, and the run fails with what GitHub answered", async () => {
  const { db, sqlite } = site()
  const { fetch: answers } = github(yearOfRun(2018, scheduledTime))
  const { fetch } = fakeFetch([
    [(c) => c.url.includes("/users/lmfaole/repos"), () => new Response("Server Error", { status: 500 })],
    [() => true, (c) => answers(c.url, { headers: c.headers })],
  ])
  await assert.rejects(syncGithub(db, { user: "lmfaole", firstYear: 2018, fetch, scheduledTime, log: () => {} }), (error: AggregateError) => {
    assert.equal(error.message, "github: 1 of 4 steps failed")
    assert.match(String(error.errors[0]), /repos\?type=all.* answered 500 Server Error/)
    return true
  })
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM github_items").get()?.n, 4)
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM github_project_commits").get()?.n, 1)
})

test("a rate limit on one repository's commits leaves it and the rest unasked and their rows as they were", async () => {
  const { db, sqlite } = site()
  sqlite.exec(`INSERT INTO github_project_commits VALUES ('navikt/aksel', 'cccc', 'kept', 1), ('lmfaole/hemmelig', 'dddd', 'kept', 1)`)
  const { fetch: answers } = github(yearOfRun(2018, scheduledTime))
  const { fetch, calls } = fakeFetch([
    [(c) => c.url.includes("/repos/lmfaole/hemmelig/commits"), () => new Response("{}", { status: 429 })],
    [() => true, (c) => answers(c.url, { headers: c.headers })],
  ])
  await assert.rejects(syncGithub(db, { user: "lmfaole", firstYear: 2018, fetch, scheduledTime, log: () => {} }), (error: AggregateError) => {
    assert.match(String(error.errors[0]), /no answer for lmfaole\/hemmelig, navikt\/aksel, slettet\/gone/)
    return true
  })
  assert.ok(!calls.some((c) => c.url.includes("/repos/navikt/aksel/") || c.url.includes("/repos/slettet/gone/")))
  assert.deepEqual(
    sqlite
      .prepare("SELECT repo, sha FROM github_project_commits ORDER BY repo")
      .all()
      .map((r) => [r.repo, r.sha]),
    [
      ["fremtind/jokul", "79ce0d3c69973b45fa534c717fdca59d61b77508"],
      ["lmfaole/hemmelig", "dddd"],
      ["navikt/aksel", "cccc"],
    ],
  )
})
