/** Every track loved on Last.fm. New loves from the first pages (newest first) until one is older than the newest stored; until the start is reached, `backfillPages` further pages each run. New loves only push older ones to later pages, so the backfill may see some twice but misses none; the key keeps them single. Unloving isn't followed. */

import type { Database, Statement } from "@lmfaole/worker/db"
import type { Fetch } from "@lmfaole/worker/fetch"
import { at, count, field, hasShape, isFields, text } from "@lmfaole/worker/json"

export interface LovesOptions {
  user: string
  key: string
  fetch: Fetch
  pageSize: number
  maxPages: number
  backfillPages: number
  log?: (message: string) => void
}

interface Loved {
  name: string
  mbid: string | null
  url: string | null
  /** When it was loved, in seconds as Last.fm writes them; none for the track being played now. */
  uts: string | undefined
  artist: { name: string; mbid: string | null }
}

interface Page {
  loves: Loved[]
  totalPages: number
}

const LOVED = { name: "string", mbid: "string?", url: "string?" } as const
const ARTIST = { name: "string", mbid: "string?" } as const

/** A loved track as Last.fm lists it, or none where it is not one. */
function readLoved(value: unknown): Loved[] {
  const artist = field(value, "artist")
  if (!hasShape(value, LOVED) || !hasShape(artist, ARTIST)) return []
  return [
    {
      name: value.name,
      mbid: value.mbid ?? null,
      url: value.url ?? null,
      uts: text(at(value, "date", "uts")),
      artist: { name: artist.name, mbid: artist.mbid ?? null },
    },
  ]
}

async function page(n: number, options: LovesOptions): Promise<Page> {
  const query = new URLSearchParams({
    method: "user.getlovedtracks",
    user: options.user,
    api_key: options.key,
    format: "json",
    limit: String(options.pageSize),
    page: String(n),
  })
  const response = await options.fetch(`https://ws.audioscrobbler.com/2.0/?${query}`, { headers: { "User-Agent": "activity (lmfaole.party)" } })
  if (!response.ok) throw new Error(`Last.fm getlovedtracks ${response.status}`)
  const lovedtracks = field(await response.json(), "lovedtracks")
  if (!isFields(lovedtracks)) throw new TypeError("Last.fm getlovedtracks: the answer has no lovedtracks")
  // One loved track comes as that track, not as a list of one.
  const track = lovedtracks["track"]
  return { loves: (Array.isArray(track) ? track : [track]).flatMap(readLoved), totalPages: Number(at(lovedtracks, "@attr", "totalPages")) }
}

const LOVE =
  "INSERT INTO loves (artist, track, loved_at, track_mbid, artist_mbid, url) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (lower(artist), lower(track)) DO NOTHING"
const STATE = "INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value"

/** The newest loves, page by page, until one is older than the newest stored. */
async function newLoves(newest: number, options: LovesOptions): Promise<Loved[]> {
  const seen: Loved[] = []
  for (let n = 1; n <= options.maxPages; n++) {
    const got = await page(n, options)
    seen.push(...got.loves)
    if (n >= got.totalPages || got.loves.some((love) => Number(love.uts ?? 0) <= newest)) break
  }
  return seen
}

/** `backfillPages` pages from `next` on, and the page to go on from the next run (0: the start was reached). */
async function backfill(next: number, options: LovesOptions): Promise<{ seen: Loved[]; next: number }> {
  const seen: Loved[] = []
  for (let n = next; n < next + options.backfillPages; n++) {
    const got = await page(n, options)
    seen.push(...got.loves)
    if (n >= got.totalPages) return { seen, next: 0 }
  }
  return { seen, next: next + Math.max(0, options.backfillPages) }
}

/** A row for each love that has a time (the track played now has none). */
function loveWrites(db: Database, seen: readonly Loved[]): Statement[] {
  const love = db.prepare(LOVE)
  return seen.flatMap((l) =>
    l.uts === undefined ? [] : [love.bind(l.artist.name, l.name, Number(l.uts), l.mbid || null, l.artist.mbid || null, l.url ?? null)],
  )
}

export async function syncLoves(db: Database, options: LovesOptions): Promise<number> {
  const newest = count((await db.prepare("SELECT MAX(loved_at) AS at FROM loves").first())?.at) ?? 0
  const state = await db.prepare("SELECT value FROM state WHERE key = 'loves_backfill_page'").first()
  const seen = await newLoves(newest, options)
  const writes: Statement[] = []
  const next = Number(text(state?.value) ?? 1)
  if (next > 0) {
    const back = await backfill(next, options)
    seen.push(...back.seen)
    writes.push(db.prepare(STATE).bind("loves_backfill_page", String(back.next)))
  }
  writes.push(...loveWrites(db, seen))
  await db.batch(writes)
  const backfilled = state === null ? "started" : `page ${next}`
  options.log?.(`loves: ${seen.length} seen${next > 0 ? `, backfill ${backfilled}` : ""}`)
  return seen.length
}
