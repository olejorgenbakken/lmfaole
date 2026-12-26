// Last.fm's loved tracks against the real `music` migrations: new loves on top, the backfill over runs, and what Last.fm's answers may look like.
// Last.fm is a fake that pages newest first, as the real one does.
import assert from "node:assert/strict"
import { test } from "node:test"

import { syncLoves } from "./loves.ts"
import { database } from "./testing.ts"

const count = (sqlite: ReturnType<typeof database>["sqlite"], table: string) => sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n

/** A fake Last.fm: loves newest first, paged. */
function lastfm(loves: { artist: string; track: string; at: number }[]) {
  return async (input: string) => {
    const url = new URL(input)
    const limit = Number(url.searchParams.get("limit")),
      page = Number(url.searchParams.get("page"))
    const sorted = [...loves].toSorted((a, b) => b.at - a.at)
    const track = sorted.slice((page - 1) * limit, page * limit).map((l) => ({ name: l.track, artist: { name: l.artist }, date: { uts: String(l.at) } }))
    return Response.json({ lovedtracks: { track, "@attr": { totalPages: String(Math.ceil(sorted.length / limit)) } } })
  }
}

test("loves: the backfill finishes over runs, with new loves on top and none twice", async () => {
  const { db, sqlite } = database("music")
  const loves = Array.from({ length: 30 }, (_, i) => ({ artist: "A", track: `t${i}`, at: 1000 + i }))
  const options = () => ({ user: "u", key: "k", fetch: lastfm(loves), pageSize: 4, maxPages: 2, backfillPages: 2 })
  await syncLoves(db, options())
  loves.push({ artist: "A", track: "new", at: 5000 }, { artist: "a", track: "T0", at: 6000 })
  for (let run = 0; run < 5; run++) await syncLoves(db, options())
  assert.equal(count(sqlite, "loves"), 31)
  assert.equal(sqlite.prepare("SELECT value FROM state WHERE key = 'loves_backfill_page'").get()?.value, "0")
})

test("a page of one love is an object, not a list, and a love without a time is not kept", async () => {
  const { db, sqlite } = database("music")
  const fetch = async () =>
    Response.json({
      lovedtracks: {
        track: { name: "Take On Me", mbid: "", url: "https://www.last.fm/x", artist: { name: "a-ha", mbid: "m" }, date: { uts: "1000" } },
        "@attr": { totalPages: "1" },
      },
    })
  await syncLoves(db, { user: "u", key: "k", fetch, pageSize: 4, maxPages: 2, backfillPages: 2 })
  assert.deepEqual(
    sqlite
      .prepare("SELECT artist, track, loved_at, track_mbid, artist_mbid, url FROM loves")
      .all()
      .map((r) => ({ ...r })),
    // An empty mbid is none.
    [{ artist: "a-ha", track: "Take On Me", loved_at: 1000, track_mbid: null, artist_mbid: "m", url: "https://www.last.fm/x" }],
  )
  const undated = async () => Response.json({ lovedtracks: { track: [{ name: "Now", artist: { name: "a-ha" } }], "@attr": { totalPages: "1" } } })
  await syncLoves(db, { user: "u", key: "k", fetch: undated, pageSize: 4, maxPages: 2, backfillPages: 2 })
  assert.equal(count(sqlite, "loves"), 1)
})

test("once the backfill is done, a run asks only the first pages, and stops at one with a love it has", async () => {
  const { db } = database("music")
  const loves = Array.from({ length: 12 }, (_, i) => ({ artist: "A", track: `t${i}`, at: 1000 + i }))
  const options = (fetch: (input: string) => Promise<Response>) => ({ user: "u", key: "k", fetch, pageSize: 4, maxPages: 3, backfillPages: 5 })
  await syncLoves(db, options(lastfm(loves)))
  loves.push({ artist: "A", track: "new", at: 5000 })
  const pages: string[] = []
  const counted = async (input: string) => {
    pages.push(new URL(input).searchParams.get("page") ?? "")
    return lastfm(loves)(input)
  }
  await syncLoves(db, options(counted))
  assert.deepEqual(pages, ["1"])
})

test("Last.fm is asked for the user's loves with the key, and an answer that is not 200 fails the run", async () => {
  const { db } = database("music")
  const asked: URL[] = []
  const fetch = async (input: string) => {
    asked.push(new URL(input))
    return new Response("Service Unavailable", { status: 503 })
  }
  await assert.rejects(syncLoves(db, { user: "u", key: "k", fetch, pageSize: 4, maxPages: 2, backfillPages: 2 }), /Last.fm getlovedtracks 503/)
  assert.equal(asked[0]?.origin, "https://ws.audioscrobbler.com")
  assert.deepEqual(Object.fromEntries(asked[0]?.searchParams ?? []), {
    method: "user.getlovedtracks",
    user: "u",
    api_key: "k",
    format: "json",
    limit: "4",
    page: "1",
  })
})
