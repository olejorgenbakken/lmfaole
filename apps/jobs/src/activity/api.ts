/** The read-only API the activity Worker answered, kept as a library: nothing routes it in this app, because the apps read the schemas themselves. Its answers carry a cache header, as they did when every row read counted against a quota. */

import type { Database } from "@lmfaole/worker/db"
import { count } from "@lmfaole/worker/json"

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=900" },
  })

/** The first second after the period that starts `year`, `month` (0-based) and `day`: the next day, month or year, by what was given. */
function periodEnd({ year, month, day }: { year: number; month: number; day: number }, given: { m: string | undefined; d: string | undefined }): number {
  if (given.d !== undefined) return Date.UTC(year, month, day + 1)
  if (given.m !== undefined) return Date.UTC(year, month + 1, 1)
  return Date.UTC(year + 1, 0, 1)
}

/** `2020`, `2020-05`, `2020-05-17` or seconds since 1970; `end` gives the first second after the period. */
export function time(value: string | null, end = false): number | null {
  if (value === null || value === "") return null
  if (/^\d{9,}$/.test(value)) return Number(value)
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value)
  if (match === null) throw new RangeError(`not a time: ${value}`)
  const [, y = "", m, d] = match
  const start = { year: Number(y), month: m === undefined ? 0 : Number(m) - 1, day: d === undefined ? 1 : Number(d) }
  return (end ? periodEnd(start, { m, d }) : Date.UTC(start.year, start.month, start.day)) / 1000
}

const limit = (value: string | null, fallback: number, max: number): number => Math.min(max, Math.max(1, Number.parseInt(value ?? "", 10) || fallback))

const GROUPS = {
  artist: { select: "artist", group: "artist" },
  track: { select: "artist, track", group: "artist, track" },
  album: { select: "album, MAX(artist) AS artist", group: "album" },
} as const

export interface Databases {
  music: Database
  games: Database
  watching: Database
}

/** What a route is asked with: the query, the period (`from`, `to`) and the databases. */
interface Asked {
  q: URLSearchParams
  from: number
  to: number
  dbs: Databases
}

const INDEX = {
  endpoints: {
    "/music/stats": "totals and plays per year",
    "/music/recent?limit=50": "the newest plays",
    "/music/top?by=artist|track|album&from=2020&to=2020-06&limit=25": "most played in a period",
    "/music/listens?from=…&to=…&limit=1000": "every play, oldest first; `next` is the `from` for the next page",
    "/music/loves?from=…&to=…&limit=100": "loved tracks, newest first",
    "/watching/stats": "entries per year and type, and the newest",
    "/watching/history?type=movie|episode&from=…&to=…&limit=100": "what was watched, newest first",
    "/watching/ratings": "everything rated, newest first",
    "/watching/letterboxd?from=…&to=…&limit=100": "the Letterboxd diary, newest watched day first",
    "/games/stats": "every game with its minutes, last played and achievements",
    "/games/sessions?from=…&to=…&limit=100": "sessions, newest first",
    "/games/achievements?from=…&to=…&limit=100": "unlocks, newest first",
  },
}

const day = (seconds: number): string => new Date(seconds * 1000).toISOString().slice(0, 10)

async function watchingStats({ dbs: { watching } }: Asked): Promise<Response> {
  const years = await watching
    .prepare("SELECT to_char(to_timestamp(watched_at), 'YYYY') AS year, type, COUNT(*) AS watched FROM watches GROUP BY year, type ORDER BY year, type")
    .all()
  const total = await watching
    .prepare("SELECT COUNT(*) AS entries, MIN(watched_at) AS first, MAX(watched_at) AS last, (SELECT COUNT(*) FROM ratings) AS ratings FROM watches")
    .first()
  return json({ ...total, years: years.results })
}

async function watchingHistory({ q, from, to, dbs: { watching } }: Asked): Promise<Response> {
  const type = q.get("type")
  if (type !== null && type !== "movie" && type !== "episode") return json({ error: "type must be movie or episode" }, 400)
  const rows = await watching
    .prepare(
      "SELECT watched_at, type, title, year, show, season, episode, trakt_id, tmdb_id, imdb_id FROM watches WHERE watched_at >= ? AND watched_at < ? AND (?::text IS NULL OR type = ?) ORDER BY watched_at DESC LIMIT ?",
    )
    .bind(from, to, type, type, limit(q.get("limit"), 100, 1000))
    .all()
  return json(rows.results)
}

async function musicStats({ dbs: { music } }: Asked): Promise<Response> {
  const total = await music
    .prepare("SELECT COUNT(*) AS plays, MIN(listened_at) AS first, MAX(listened_at) AS last, COUNT(DISTINCT artist) AS artists FROM listens")
    .first()
  const years = await music
    .prepare("SELECT to_char(to_timestamp(listened_at), 'YYYY') AS year, COUNT(*) AS plays FROM listens GROUP BY year ORDER BY year")
    .all()
  const undated = await music.prepare("SELECT source, COUNT(*) AS plays FROM undated_listens GROUP BY source").all()
  return json({ ...total, years: years.results, undated: undated.results })
}

async function musicTop({ q, from, to, dbs: { music } }: Asked): Promise<Response> {
  const by = q.get("by") ?? "artist"
  if (by !== "artist" && by !== "track" && by !== "album") return json({ error: "by must be artist, track or album" }, 400)
  const group = GROUPS[by]
  const albumOnly = by === "album" ? "AND album IS NOT NULL" : ""
  const rows = await music
    .prepare(
      `SELECT ${group.select}, COUNT(*) AS plays FROM listens WHERE listened_at >= ? AND listened_at < ? ${albumOnly} GROUP BY ${group.group} ORDER BY plays DESC LIMIT ?`,
    )
    .bind(from, to, limit(q.get("limit"), 25, 200))
    .all()
  return json(rows.results)
}

async function musicListens({ q, from, to, dbs: { music } }: Asked): Promise<Response> {
  const rows = await music
    .prepare(
      "SELECT listened_at, artist, track, album, duration_ms, spotify_id, recording_mbid, release_mbid, artist_mbids, client FROM listens WHERE listened_at >= ? AND listened_at < ? ORDER BY listened_at LIMIT ?",
    )
    .bind(from, to, limit(q.get("limit"), 1000, 1000))
    .all()
  const last = count(rows.results.at(-1)?.listened_at)
  return json({ listens: rows.results, next: last === undefined ? null : last + 1 })
}

/** A route that lists rows of a period, newest first: its query (`from`, `to`, the limit, in that order) and its limit's default and most. */
const period =
  (pick: (dbs: Databases) => Database, sql: string, { fallback, max }: { fallback: number; max: number }) =>
  async ({ q, from, to, dbs }: Asked): Promise<Response> =>
    json(
      (
        await pick(dbs)
          .prepare(sql)
          .bind(from, to, limit(q.get("limit"), fallback, max))
          .all()
      ).results,
    )

/** A route that lists every row of a table. */
const every =
  (pick: (dbs: Databases) => Database, sql: string) =>
  async ({ dbs }: Asked): Promise<Response> =>
    json((await pick(dbs).prepare(sql).all()).results)

const ROUTES: Readonly<Record<string, (asked: Asked) => Promise<Response>>> = {
  "/": async () => json(INDEX),
  "/music/loves": period(
    (dbs) => dbs.music,
    "SELECT loved_at, artist, track, track_mbid, url FROM loves WHERE loved_at >= ? AND loved_at < ? ORDER BY loved_at DESC LIMIT ?",
    { fallback: 100, max: 1000 },
  ),
  "/watching/stats": watchingStats,
  "/watching/history": watchingHistory,
  "/watching/letterboxd": async ({ q, from, to, dbs: { watching } }) => {
    const rows = await watching
      .prepare(
        "SELECT id, kind, watched_on, title, year, rating, rewatch, liked, tmdb_id, review, link, poster, published_at FROM letterboxd WHERE watched_on >= ? AND watched_on < ? ORDER BY watched_on DESC, published_at DESC LIMIT ?",
      )
      .bind(day(from), day(to), limit(q.get("limit"), 100, 1000))
      .all()
    return json({ entries: rows.results })
  },
  "/watching/ratings": every((dbs) => dbs.watching, "SELECT type, trakt_id, title, year, rating, rated_at FROM ratings ORDER BY rated_at DESC"),
  "/games/stats": every(
    (dbs) => dbs.games,
    "SELECT source, game_id, name, platform, minutes, last_played, achievements_total, achievements_earned FROM games ORDER BY last_played DESC",
  ),
  "/games/sessions": period(
    (dbs) => dbs.games,
    "SELECT s.source, s.game_id, g.name, g.platform, s.first_seen, s.last_seen, s.minutes, s.events FROM sessions s JOIN games g USING (source, game_id) WHERE s.last_seen >= ? AND s.first_seen < ? ORDER BY s.last_seen DESC LIMIT ?",
    { fallback: 100, max: 1000 },
  ),
  "/games/achievements": period(
    (dbs) => dbs.games,
    "SELECT a.source, a.game_id, g.name AS game, a.title, a.description, a.points, a.hardcore, a.unlocked_at FROM achievements a LEFT JOIN games g USING (source, game_id) WHERE a.unlocked_at >= ? AND a.unlocked_at < ? ORDER BY a.unlocked_at DESC LIMIT ?",
    { fallback: 100, max: 1000 },
  ),
  "/music/stats": musicStats,
  "/music/recent": async ({ q, dbs: { music } }) => {
    const rows = await music
      .prepare("SELECT listened_at, artist, track, album, spotify_id, recording_mbid FROM listens ORDER BY listened_at DESC LIMIT ?")
      .bind(limit(q.get("limit"), 50, 500))
      .all()
    return json(rows.results)
  },
  "/music/top": musicTop,
  "/music/listens": musicListens,
}

export async function handle(request: Request, dbs: Databases): Promise<Response> {
  const url = new URL(request.url)
  const q = url.searchParams
  let from: number, to: number
  try {
    from = time(q.get("from")) ?? 0
    to = time(q.get("to"), true) ?? 2 ** 31
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 400)
  }
  const route = Object.hasOwn(ROUTES, url.pathname) ? ROUTES[url.pathname] : undefined
  return route === undefined ? json({ error: "not found" }, 404) : route({ q, from, to, dbs })
}
