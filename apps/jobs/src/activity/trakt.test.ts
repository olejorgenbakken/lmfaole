// Trakt against the real `watching` migrations: the history filled forward and backward over runs, the ratings kept as Trakt has them, and the row
// each entry becomes. Trakt is a fake that filters and pages as the real one does, so the walk over pages is what is tested.
import assert from "node:assert/strict"
import { test } from "node:test"

import { ratingRow, syncTrakt, watchRow, type Entry, type Rating } from "./trakt.ts"
import { database } from "./testing.ts"

const count = (sqlite: ReturnType<typeof database>["sqlite"], table: string) => sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n

/** A fake Trakt: history newest first, filtered by start_at/end_at (both inclusive), paged. */
function trakt(history: Entry[], ratings: Rating[]) {
  return async (input: string) => {
    const url = new URL(input)
    const limit = Number(url.searchParams.get("limit")),
      page = Number(url.searchParams.get("page"))
    if (url.pathname.endsWith("/ratings")) return Response.json(ratings.slice((page - 1) * limit, page * limit))
    const start = url.searchParams.get("start_at"),
      end = url.searchParams.get("end_at")
    const all = history
      .filter((e) => (start === null || e.watched_at >= start) && (end === null || e.watched_at <= end))
      .toSorted((a, b) => b.watched_at.localeCompare(a.watched_at))
    return Response.json(all.slice((page - 1) * limit, page * limit))
  }
}

const entry = (id: number, day: number): Entry => ({
  id,
  watched_at: new Date(Date.UTC(2020, 0, day)).toISOString(),
  action: "watch",
  type: "movie",
  movie: { title: `M${id}`, year: 2000, ids: { trakt: id } },
})
const rating = (id: number, value: number): Rating => ({
  rated_at: "2020-01-01T00:00:00.000Z",
  rating: value,
  type: "movie",
  movie: { title: `M${id}`, ids: { trakt: id } },
})

test("Trakt: the backfill walks back over runs, new entries come in, and a rating taken off goes", async () => {
  const { db, sqlite } = database("watching")
  const history = Array.from({ length: 23 }, (_, i) => entry(i + 1, i + 1))
  const options = (fetch: ReturnType<typeof trakt>) => ({ user: "u", clientId: "c", fetch, now: Date.UTC(2021, 0, 1) / 1000, pageSize: 5, backfillPages: 2 })
  await syncTrakt(db, options(trakt(history, [rating(1, 8), rating(2, 5)])))
  assert.equal(count(sqlite, "watches"), 9)
  for (let run = 0; run < 3; run++) await syncTrakt(db, options(trakt(history, [rating(1, 9)])))
  assert.equal(count(sqlite, "watches"), 23)
  assert.equal(sqlite.prepare("SELECT value FROM state WHERE key = 'history_done'").get()?.value, "1")
  history.push(entry(100, 25))
  await syncTrakt(db, options(trakt(history, [rating(1, 9)])))
  assert.equal(count(sqlite, "watches"), 24)
  assert.deepEqual(
    sqlite
      .prepare("SELECT trakt_id, rating FROM ratings")
      .all()
      .map((r) => ({ ...r })),
    [{ trakt_id: 1, rating: 9 }],
  )
})

test("an episode's row: its own title and numbers, the show's name, year and ids, and the show's IMDb id where it has none", () => {
  const episode: Entry = {
    id: 7,
    watched_at: "2026-11-20T21:00:00.000Z",
    action: "scrobble",
    type: "episode",
    episode: { title: "Pilot", season: 1, number: 2, ids: { trakt: 70, tmdb: 700 } },
    show: { title: "Twin Peaks", year: 1990, ids: { trakt: 1, imdb: "tt0098936" } },
  }
  assert.deepEqual(watchRow(episode).slice(0, -1), [
    7,
    Date.UTC(2026, 10, 20, 21) / 1000,
    "scrobble",
    "episode",
    "Pilot",
    1990,
    "Twin Peaks",
    1,
    2,
    70,
    1,
    700,
    "tt0098936",
  ])
  // The raw entry is kept whole, for what a later reader may want of it.
  assert.deepEqual(JSON.parse(String(watchRow(episode).at(-1))), episode)
  const untitled = watchRow({ ...episode, episode: { season: 3, number: 4, ids: {} } })
  assert.equal(untitled[4], "S3E4")
  assert.equal(watchRow({ ...episode, episode: { ids: {} } })[4], "S?E?")
})

test("a movie's row has its own year and no show, season or episode", () => {
  const row = watchRow({
    id: 1,
    watched_at: "2020-01-01T00:00:00.000Z",
    action: "watch",
    type: "movie",
    movie: { title: "Heat", year: 1995, ids: { trakt: 9, imdb: "tt0113277" } },
  })
  assert.deepEqual(row.slice(4, 13), ["Heat", 1995, null, null, null, 9, null, null, "tt0113277"])
})

test("a rating's row: its type and id, and a season named by its show", () => {
  const season: Rating = {
    rated_at: "2026-01-01T00:00:00.000Z",
    rating: 8,
    type: "season",
    season: { number: 2, ids: { trakt: 20 } },
    show: { title: "Twin Peaks", year: 1990, ids: { trakt: 1 } },
  }
  assert.deepEqual(ratingRow(season).slice(0, -1), ["season", 20, 8, Date.UTC(2026, 0, 1) / 1000, "Twin Peaks S2", 1990])
  const show: Rating = { rated_at: "2026-01-01T00:00:00.000Z", rating: 9, type: "show", show: { title: "Twin Peaks", year: 1990, ids: { trakt: 1 } } }
  assert.deepEqual(ratingRow(show).slice(0, -1), ["show", 1, 9, Date.UTC(2026, 0, 1) / 1000, "Twin Peaks", 1990])
})

test("Trakt is asked with the client id and its API version, and an answer that is not 200 fails the run with nothing written", async () => {
  const { db, sqlite } = database("watching")
  const asked: { url: string; headers: Record<string, string> }[] = []
  const fetch = async (input: string, init?: RequestInit) => {
    asked.push({ url: input, headers: Object.fromEntries(new Headers(init?.headers)) })
    return input.includes("/ratings") ? new Response("down", { status: 503 }) : Response.json([])
  }
  await assert.rejects(syncTrakt(db, { user: "o le", clientId: "c", fetch, now: 0, pageSize: 5, backfillPages: 1 }), /Trakt ratings 503/)
  assert.ok(asked[0]?.url.startsWith("https://api.trakt.tv/users/o%20le/history?"))
  assert.equal(asked[0]?.headers["trakt-api-key"], "c")
  assert.equal(asked[0]?.headers["trakt-api-version"], "2")
  assert.equal(count(sqlite, "state"), 0)
})
