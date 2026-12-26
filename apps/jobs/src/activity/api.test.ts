// The read-only API against the real migrations of all three databases: every endpoint's query must match the schema, the periods and limits are
// read as the index page says, and a bad question is a 400, not a 500. What the syncs write is tested with them.
import assert from "node:assert/strict"
import { test } from "node:test"

import { field, isFields, list } from "@lmfaole/worker/json"

import { type Databases, handle, time } from "./api.ts"
import { database } from "./testing.ts"

function databases() {
  const music = database("music"),
    games = database("gameplay"),
    watching = database("watching")
  return { sqlite: { music: music.sqlite, games: games.sqlite, watching: watching.sqlite }, dbs: { music: music.db, games: games.db, watching: watching.db } }
}

const ask = async (dbs: Databases, path: string): Promise<{ status: number; body: unknown; headers: Headers }> => {
  const response = await handle(new Request(`https://x${path}`), dbs)
  return { status: response.status, body: await response.json(), headers: response.headers }
}

const listen = (sqlite: ReturnType<typeof databases>["sqlite"], played: { at: number; track: string; album?: string | null }) =>
  sqlite.music.prepare("INSERT INTO listens (listened_at, artist, track, album) VALUES (?, 'A', ?, ?)").run(played.at, played.track, played.album ?? null)

test("times: periods, ends and raw seconds", () => {
  assert.equal(time("2020"), Date.UTC(2020, 0, 1) / 1000)
  assert.equal(time("2020", true), Date.UTC(2021, 0, 1) / 1000)
  assert.equal(time("2020-12", true), Date.UTC(2021, 0, 1) / 1000)
  assert.equal(time("2020-02-29", true), Date.UTC(2020, 2, 1) / 1000)
  assert.equal(time("1600000000"), 1600000000)
  assert.equal(time(null), null)
  assert.equal(time(""), null)
  assert.throws(() => time("yesterday"))
  // A short number is not a time in seconds (it would be 1970), and not a year either.
  assert.throws(() => time("12345"))
})

test("every endpoint on the index page answers from the real schema, cached and open to every origin", async () => {
  const { dbs } = databases()
  const index = await ask(dbs, "/")
  const endpoints = field(index.body, "endpoints")
  const paths = Object.keys(isFields(endpoints) ? endpoints : {}).map((p) =>
    p.replaceAll("…", "2020").replace("by=artist|track|album", "by=album").replace("type=movie|episode", "type=movie"),
  )
  assert.equal(paths.length, 12)
  for (const path of paths) {
    const { status, headers } = await ask(dbs, path)
    assert.equal(status, 200, path)
    assert.equal(headers.get("Content-Type"), "application/json; charset=utf-8")
    assert.equal(headers.get("Access-Control-Allow-Origin"), "*")
    assert.equal(headers.get("Cache-Control"), "public, max-age=900")
  }
})

test("top counts plays in the period", async () => {
  const { dbs, sqlite } = databases()
  const at = Date.UTC(2020, 5, 1) / 1000
  listen(sqlite, { at, track: "x" })
  listen(sqlite, { at: at + 1, track: "x" })
  listen(sqlite, { at: at + 2, track: "y" })
  listen(sqlite, { at: Date.UTC(2021, 0, 2) / 1000, track: "y" })
  assert.deepEqual((await ask(dbs, "/music/top?by=track&from=2020&to=2020")).body, [
    { artist: "A", track: "x", plays: 2 },
    { artist: "A", track: "y", plays: 1 },
  ])
})

test("top by album leaves out plays without one, and by artist is the default", async () => {
  const { dbs, sqlite } = databases()
  listen(sqlite, { at: 100, track: "x", album: "Hunting High and Low" })
  listen(sqlite, { at: 101, track: "y", album: "Hunting High and Low" })
  listen(sqlite, { at: 102, track: "z" })
  assert.deepEqual((await ask(dbs, "/music/top?by=album")).body, [{ album: "Hunting High and Low", artist: "A", plays: 2 }])
  assert.deepEqual((await ask(dbs, "/music/top")).body, [{ artist: "A", plays: 3 }])
})

test("the listens come oldest first, a page at a time, with where the next one starts", async () => {
  const { dbs, sqlite } = databases()
  const at = 1_600_000_000
  for (const t of [at, at + 10, at + 20]) listen(sqlite, { at: t, track: `t${t}` })
  const times = (page: unknown) => list(field(page, "listens")).map((l) => field(l, "listened_at"))
  const first = (await ask(dbs, "/music/listens?limit=2")).body
  assert.deepEqual(times(first), [at, at + 10])
  assert.equal(field(first, "next"), at + 11)
  const second = (await ask(dbs, `/music/listens?from=${String(field(first, "next"))}&limit=2`)).body
  assert.deepEqual(times(second), [at + 20])
  assert.deepEqual((await ask(dbs, `/music/listens?from=${at + 21}`)).body, { listens: [], next: null })
})

test("a limit is a whole number from 1 to the endpoint's largest; anything else is its default", async () => {
  const { dbs, sqlite } = databases()
  for (let at = 1; at <= 60; at++) listen(sqlite, { at, track: `t${at}` })
  const count = async (path: string) => list((await ask(dbs, path)).body).length
  assert.equal(await count("/music/recent"), 50)
  assert.equal(await count("/music/recent?limit=3"), 3)
  assert.equal(await count("/music/recent?limit=0"), 50)
  assert.equal(await count("/music/recent?limit=abc"), 50)
  assert.equal(await count("/music/recent?limit=-5"), 1)
  assert.equal(await count("/music/top?by=track&limit=1000"), 60)
})

test("what was watched: newest first, one type when asked, and the Letterboxd diary by its day", async () => {
  const { dbs, sqlite } = databases()
  const watch = sqlite.watching.prepare("INSERT INTO watches (id, watched_at, action, type, title, raw) VALUES (?, ?, 'watch', ?, ?, '{}')")
  watch.run(1, 100, "movie", "Heat")
  watch.run(2, 200, "episode", "S1E1")
  assert.deepEqual(
    list((await ask(dbs, "/watching/history")).body).map((w) => field(w, "title")),
    ["S1E1", "Heat"],
  )
  assert.deepEqual(
    list((await ask(dbs, "/watching/history?type=movie")).body).map((w) => field(w, "title")),
    ["Heat"],
  )
  const diary = sqlite.watching.prepare(
    "INSERT INTO letterboxd (id, kind, watched_on, title, rewatch, liked, link, published_at, raw) VALUES (?, 'watch', ?, ?, 0, 0, '', 0, '')",
  )
  diary.run("a", "2026-11-12", "Heat")
  diary.run("b", "2026-11-21", "Small Talk")
  diary.run("c", "2026-12-01", "Later")
  // `to=2026-11` ends at 1 December: a diary day is a day, so the period is read as days too.
  assert.deepEqual(
    list(field((await ask(dbs, "/watching/letterboxd?from=2026-11&to=2026-11")).body, "entries")).map((e) => field(e, "title")),
    ["Small Talk", "Heat"],
  )
})

test("a bad question is a 400 that says why, an unknown path a 404", async () => {
  const { dbs } = databases()
  const answer = async (path: string) => {
    const { status, body } = await ask(dbs, path)
    return [status, body]
  }
  assert.deepEqual(await answer("/music/top?from=yesterday"), [400, { error: "not a time: yesterday" }])
  assert.deepEqual(await answer("/music/top?by=genre"), [400, { error: "by must be artist, track or album" }])
  assert.deepEqual(await answer("/watching/history?type=show"), [400, { error: "type must be movie or episode" }])
  assert.deepEqual(await answer("/music/nothing"), [404, { error: "not found" }])
})
