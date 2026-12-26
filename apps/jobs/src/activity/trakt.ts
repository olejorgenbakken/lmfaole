/** Trakt's watch history and ratings, read from the public profile (only the app's client id is needed). The history is filled two ways: new entries from a week before the newest stored, and, until it reaches the start, `backfillPages` older pages each run. */

import type { Database, Statement } from "@lmfaole/worker/db"
import type { Fetch } from "@lmfaole/worker/fetch"
import { field, hasShape, list, type Shaped, text } from "@lmfaole/worker/json"

const API = "https://api.trakt.tv"

const IDS = { trakt: "number?", tmdb: "number?", imdb: "string?" } as const
const ITEM = { title: "string?", year: "number?", number: "number?", season: "number?" } as const

type Item = Shaped<typeof ITEM> & { readonly ids: Shaped<typeof IDS> }

export interface Entry {
  id: number
  watched_at: string
  action: string
  type: "movie" | "episode"
  movie?: Item
  episode?: Item
  show?: Item
}

export interface Rating {
  rated_at: string
  rating: number
  type: "movie" | "show" | "season" | "episode"
  movie?: Item
  show?: Item
  season?: Item
  episode?: Item
}

function isItem(value: unknown): value is Item {
  return hasShape(value, ITEM) && hasShape(field(value, "ids"), IDS)
}

/** Whether the fields of `value` named in `keys` are each an item or left out. */
const itemsOrNone = (value: unknown, keys: readonly string[]): boolean =>
  keys.every((key) => {
    const item = field(value, key)
    return item === undefined || isItem(item)
  })

const ENTRY = { id: "number", watched_at: "string", action: "string", type: "string" } as const
const RATING_FIELDS = { rated_at: "string", rating: "number", type: "string" } as const
const RATED = ["movie", "show", "season", "episode"]

function isEntry(value: unknown): value is Entry {
  return hasShape(value, ENTRY) && (value.type === "movie" || value.type === "episode") && itemsOrNone(value, ["movie", "episode", "show"])
}

function isRating(value: unknown): value is Rating {
  return hasShape(value, RATING_FIELDS) && RATED.includes(value.type) && itemsOrNone(value, RATED)
}

export interface TraktOptions {
  user: string
  clientId: string
  fetch: Fetch
  now: number
  pageSize: number
  backfillPages: number
  log?: (message: string) => void
}

const seconds = (iso: string): number => Math.floor(Date.parse(iso) / 1000)
const iso = (at: number): string => new Date(at * 1000).toISOString()

async function ask(path: string, query: Record<string, string>, options: TraktOptions): Promise<unknown> {
  const response = await options.fetch(`${API}/users/${encodeURIComponent(options.user)}/${path}?${new URLSearchParams(query)}`, {
    headers: { "trakt-api-version": "2", "trakt-api-key": options.clientId, "User-Agent": "activity (lmfaole.party)" },
  })
  if (!response.ok) throw new Error(`Trakt ${path} ${response.status}`)
  return response.json()
}

const NO_ITEM: Item = { ids: {} }

/** An entry's title, or for an episode without one its season and number. */
const titleOf = (entry: Entry, item: Item): string => item.title ?? (entry.type === "episode" ? `S${item.season ?? "?"}E${item.number ?? "?"}` : "?")

/** The year, the season and the episode number of an entry: a movie's own year, an episode's show's. */
function placeOf(entry: Entry, item: Item): [number | null, number | null, number | null] {
  if (entry.type === "movie") return [item.year ?? null, null, null]
  return [entry.show?.year ?? null, item.season ?? null, item.number ?? null]
}

/** Trakt's id of the item and of its show, TMDB's of the item, and IMDb's of the item or else its show. */
const idsOf = (item: Item, show: Item | undefined): unknown[] => [
  item.ids.trakt ?? null,
  show?.ids.trakt ?? null,
  item.ids.tmdb ?? null,
  item.ids.imdb ?? show?.ids.imdb ?? null,
]

export function watchRow(entry: Entry): unknown[] {
  const item = (entry.type === "movie" ? entry.movie : entry.episode) ?? NO_ITEM
  const show = entry.show
  const [year, season, episode] = placeOf(entry, item)
  return [
    entry.id,
    seconds(entry.watched_at),
    entry.action,
    entry.type,
    titleOf(entry, item),
    year,
    show?.title ?? null,
    season,
    episode,
    ...idsOf(item, show),
    JSON.stringify(entry),
  ]
}

export function ratingRow(rating: Rating): unknown[] {
  const item = rating[rating.type] ?? { ids: {} }
  const title = item.title ?? (rating.show?.title ? `${rating.show.title}${rating.type === "season" ? ` S${item.number}` : ""}` : "?")
  return [rating.type, item.ids.trakt ?? 0, rating.rating, seconds(rating.rated_at), title, item.year ?? rating.show?.year ?? null, JSON.stringify(rating)]
}

const WATCH =
  "INSERT OR IGNORE INTO watches (id, watched_at, action, type, title, year, show, season, episode, trakt_id, show_trakt_id, tmdb_id, imdb_id, raw) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
const RATING = `INSERT INTO ratings (type, trakt_id, rating, rated_at, title, year, raw) VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (type, trakt_id) DO UPDATE SET rating = EXCLUDED.rating, rated_at = EXCLUDED.rated_at, title = EXCLUDED.title, year = EXCLUDED.year, raw = EXCLUDED.raw
WHERE ratings.raw IS DISTINCT FROM EXCLUDED.raw`
const STATE =
  "INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE state.value IS DISTINCT FROM EXCLUDED.value"

type History = (query: Record<string, string>, n: number) => Promise<Entry[]>

async function readState(db: Database): Promise<Map<string, string>> {
  const state = new Map<string, string>()
  for (const row of (await db.prepare("SELECT key, value FROM state").all()).results) {
    const key = text(row.key)
    const value = text(row.value)
    if (key !== undefined && value !== undefined) state.set(key, value)
  }
  return state
}

/** A week back from the newest stored, for entries added afterwards with an earlier time; the id keeps them single. */
async function recentEntries(newest: string | undefined, history: History, pageSize: number): Promise<Entry[]> {
  const entries: Entry[] = []
  if (newest === undefined) return entries
  for (let n = 1; n <= 2; n++) {
    const got = await history({ start_at: iso(Number(newest) - 7 * 86400) }, n)
    entries.push(...got)
    if (got.length < pageSize) break
  }
  return entries
}

/** `backfillPages` older pages, from where the last run stopped; `state` learns where this one stopped, and whether it reached the start. */
async function olderEntries(state: Map<string, string>, history: History, options: TraktOptions): Promise<Entry[]> {
  const entries: Entry[] = []
  if (state.get("history_done") === "1") return entries
  let end = state.get("history_end") ?? iso(options.now)
  for (let n = 0; n < options.backfillPages; n++) {
    const got = await history({ end_at: end }, 1)
    entries.push(...got)
    if (got.length < options.pageSize) {
      state.set("history_done", "1")
      break
    }
    // The oldest second of the page is asked again (end_at is inclusive), so entries sharing it aren't lost.
    end = got.reduce((oldest, entry) => (entry.watched_at < oldest ? entry.watched_at : oldest), end)
  }
  state.set("history_end", end)
  return entries
}

async function allRatings(options: TraktOptions): Promise<Rating[]> {
  const ratings: Rating[] = []
  for (let n = 1; ; n++) {
    const got = list(await ask("ratings", { page: String(n), limit: String(options.pageSize) }, options)).filter(isRating)
    ratings.push(...got)
    if (got.length < options.pageSize) return ratings
  }
}

export async function syncTrakt(db: Database, options: TraktOptions): Promise<{ entries: number; ratings: number }> {
  const state = await readState(db)
  const history: History = async (query, n) =>
    list(await ask("history", { ...query, page: String(n), limit: String(options.pageSize) }, options)).filter(isEntry)
  const newest = state.get("history_newest")
  const recent = await recentEntries(newest, history, options.pageSize)
  const older = await olderEntries(state, history, options)
  const entries = [...recent, ...older]
  const ratings = await allRatings(options)

  const watch = db.prepare(WATCH),
    rate = db.prepare(RATING),
    set = db.prepare(STATE)
  const writes: Statement[] = [
    ...entries.map((entry) => watch.bind(...watchRow(entry))),
    ...ratings.map((rating) => rate.bind(...ratingRow(rating))),
    // A rating taken off on Trakt goes here too.
    db
      .prepare("DELETE FROM ratings WHERE type || ':' || trakt_id NOT IN (SELECT value FROM jsonb_array_elements_text(?::jsonb))")
      .bind(JSON.stringify(ratings.map((r) => `${r.type}:${r[r.type]?.ids.trakt ?? 0}`))),
  ]
  const newestSeen = Math.max(Number(newest ?? 0), ...entries.map((entry) => seconds(entry.watched_at)))
  if (newestSeen > 0) writes.push(set.bind("history_newest", String(newestSeen)))
  for (const key of ["history_end", "history_done"]) if (state.has(key)) writes.push(set.bind(key, state.get(key)))
  await db.batch(writes)
  options.log?.(
    `trakt: ${entries.length} history entries (${older.length} backfill${state.get("history_done") === "1" ? ", done" : ""}), ${ratings.length} ratings`,
  )
  return { entries: entries.length, ratings: ratings.length }
}
