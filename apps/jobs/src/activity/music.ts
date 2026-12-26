/** Copies new listens from ListenBrainz into its schema. The cursor is the newest `listened_at` stored; once caught up, each run starts `overlap` seconds before it, so listens that reach ListenBrainz late (offline players, MusicBrainz matches added afterwards) still come in. While still filling in the past it starts at the cursor: a few busy days hold more plays than a run fetches, and starting before them would never get past them. */

import type { Database } from "@lmfaole/worker/db"
import type { Fetch } from "@lmfaole/worker/fetch"
import { text } from "@lmfaole/worker/json"
import { type Listen, listensAfter, row } from "./listenbrainz.ts"

export interface Options {
  user: string
  fetch: Fetch
  pageSize: number
  maxPages: number
  overlap: number
  /** Seconds since 1970. */
  now: number
  log?: (message: string) => void
}

// A play already stored is only written again when ListenBrainz has changed it (a MusicBrainz match, mostly); unchanged rows cost no writes.
const COLUMNS = ["album", "duration_ms", "spotify_id", "recording_mbid", "release_mbid", "artist_mbids", "client", "recording_msid", "inserted_at"]
export const UPSERT = `INSERT INTO listens (listened_at, artist, track, ${COLUMNS.join(", ")})
VALUES (?, ?, ?, ${COLUMNS.map(() => "?").join(", ")})
ON CONFLICT (listened_at, lower(artist), lower(track)) DO UPDATE SET ${COLUMNS.map((c) => `${c} = EXCLUDED.${c}`).join(", ")}
WHERE (${COLUMNS.map((c) => `listens.${c}`).join(", ")}) IS DISTINCT FROM (${COLUMNS.map((c) => `EXCLUDED.${c}`).join(", ")})`

async function store(db: Database, listens: readonly Listen[]): Promise<void> {
  const upsert = db.prepare(UPSERT)
  await db.batch(listens.map((listen) => upsert.bind(...row(listen))))
}

/** The stored cursor, and where this run asks from: just before it when it is behind, `overlap` back when it is not. */
async function start(db: Database, options: Options): Promise<{ cursor: number; minTs: number }> {
  const stored = await db.prepare("SELECT value FROM state WHERE key = 'cursor'").first()
  const cursor = Number(text(stored?.value) ?? 0)
  return { cursor, minTs: cursor < options.now - options.overlap ? Math.max(0, cursor - 1) : Math.max(0, cursor - options.overlap) }
}

export async function sync(db: Database, options: Options): Promise<{ fetched: number; cursor: number }> {
  let { cursor, minTs } = await start(db, options)
  let fetched = 0
  for (let page = 0; page < options.maxPages; page++) {
    const listens = await listensAfter({ user: options.user, minTs, count: options.pageSize }, options.fetch)
    if (listens.length === 0) break
    await store(db, listens)
    fetched += listens.length
    const newest = Math.max(...listens.map((listen) => listen.listened_at))
    cursor = Math.max(cursor, newest)
    // Saved after every page, so a run cut short (CPU or time limits) keeps what it did.
    await db.prepare("INSERT INTO state (key, value) VALUES ('cursor', ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value").bind(String(cursor)).run()
    if (listens.length < options.pageSize) break
    // One second back, so listens sharing the newest second that didn't fit on this page come on the next; the key makes the repeats harmless.
    minTs = newest - 1 > minTs ? newest - 1 : newest
  }
  await db.prepare("INSERT INTO state (key, value) VALUES ('cursor', ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value").bind(String(cursor)).run()
  options.log?.(`listens: ${fetched} fetched, cursor ${new Date(cursor * 1000).toISOString()}`)
  return { fetched, cursor }
}
