/** Copies what is played on Steam and RetroAchievements into its schema. Neither service keeps a history of sessions, so it is made here: each run compares with what was stored and keeps the difference as an event. Only what changed is written. */

import type { Database, Statement } from "@lmfaole/worker/db"
import type { Fetch } from "@lmfaole/worker/fetch"
import { count, text } from "@lmfaole/worker/json"
import { type Account, earnedBetween, profile, recentGames, utc } from "./retroachievements.ts"
import { achievements, mainPlatform, type OwnedGame, ownedGames } from "./steam.ts"

export interface GamesOptions {
  steam: { key: string; id: string }
  ra: { user: string; key: string }
  fetch: Fetch
  now: number
  /** Steam answers one game's achievements per request; the rest wait for the next run. */
  maxAchievementGames: number
  log?: (message: string) => void
}

interface Stored {
  source: string
  game_id: string
  minutes: number | null
  last_played: number | null
  achievements_checked: number | null
}

const UPSERT_GAME = `INSERT INTO games (source, game_id, name, platform, minutes, last_played, achievements_total, achievements_earned, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (source, game_id) DO UPDATE SET
  name = EXCLUDED.name, platform = EXCLUDED.platform, minutes = EXCLUDED.minutes, last_played = EXCLUDED.last_played,
  achievements_total = COALESCE(EXCLUDED.achievements_total, games.achievements_total), achievements_earned = COALESCE(EXCLUDED.achievements_earned, games.achievements_earned),
  updated_at = EXCLUDED.updated_at
WHERE games.name IS DISTINCT FROM EXCLUDED.name OR games.platform IS DISTINCT FROM EXCLUDED.platform OR games.minutes IS DISTINCT FROM EXCLUDED.minutes OR games.last_played IS DISTINCT FROM EXCLUDED.last_played
  OR (EXCLUDED.achievements_total IS NOT NULL AND games.achievements_total IS DISTINCT FROM EXCLUDED.achievements_total)
  OR (EXCLUDED.achievements_earned IS NOT NULL AND games.achievements_earned IS DISTINCT FROM EXCLUDED.achievements_earned)`

// Two growths with the same «last played» are one event with both.
const EVENT = `INSERT INTO play_events (source, game_id, at, minutes_total, minutes_added, baseline, presence) VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (source, game_id, at) DO UPDATE SET minutes_total = EXCLUDED.minutes_total, minutes_added = COALESCE(play_events.minutes_added, 0) + COALESCE(EXCLUDED.minutes_added, 0), presence = COALESCE(EXCLUDED.presence, play_events.presence)`

const ACHIEVEMENT = `INSERT INTO achievements (source, achievement_id, game_id, title, description, points, hardcore, unlocked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (source, achievement_id, hardcore) DO NOTHING`

/** What each part of a run works with: the database, its three statements, what was stored, and the options. */
interface Run {
  db: Database
  options: GamesOptions
  stored: Map<string, Stored>
  upsertGame: Statement
  event: Statement
  achievement: Statement
}

/** What a part of a run writes, and how many play events and unlocks that is. */
interface Part {
  writes: Statement[]
  events: number
  unlocks: number
}

async function storedGames(db: Database): Promise<Map<string, Stored>> {
  const rows = await db.prepare("SELECT source, game_id, minutes, last_played, achievements_checked FROM games").all()
  const stored = new Map<string, Stored>()
  for (const row of rows.results) {
    const source = text(row.source)
    const gameId = text(row.game_id)
    if (source === undefined || gameId === undefined) continue
    stored.set(`${source}:${gameId}`, {
      source,
      game_id: gameId,
      minutes: count(row.minutes) ?? null,
      last_played: count(row.last_played) ?? null,
      achievements_checked: count(row.achievements_checked) ?? null,
    })
  }
  return stored
}

/** The play event of a Steam game whose minutes grew since the last run (or that is new with minutes), or none. */
function steamEvent({ event, stored, options }: Run, game: OwnedGame): Statement | null {
  const id = String(game.appid)
  const before = stored.get(`steam:${id}`)
  const lastPlayed = game.rtime_last_played || null
  if (before === undefined)
    return game.playtime_forever > 0 ? event.bind("steam", id, lastPlayed ?? options.now, game.playtime_forever, game.playtime_forever, true, null) : null
  const minutes = before.minutes ?? 0
  if (game.playtime_forever <= minutes) return null
  const at = lastPlayed !== null && lastPlayed > (before.last_played ?? 0) ? lastPlayed : options.now
  return event.bind("steam", id, at, game.playtime_forever, game.playtime_forever - minutes, false, null)
}

function steamGames(run: Run, owned: readonly OwnedGame[]): Part {
  const writes: Statement[] = []
  let events = 0
  for (const game of owned) {
    const played = steamEvent(run, game)
    if (played !== null) {
      writes.push(played)
      events++
    }
    writes.push(
      run.upsertGame.bind(
        "steam",
        String(game.appid),
        game.name,
        mainPlatform(game),
        game.playtime_forever,
        game.rtime_last_played || null,
        null,
        null,
        run.options.now,
      ),
    )
  }
  return { writes, events, unlocks: 0 }
}

/** The achievements of the Steam games played since theirs were last fetched, the most recently played first. */
async function steamAchievements({ db, stored, options, achievement }: Run, owned: readonly OwnedGame[]): Promise<Part & { checked: number }> {
  const due = owned
    .filter((game) => game.playtime_forever > 0 && stored.get(`steam:${game.appid}`)?.achievements_checked !== game.playtime_forever)
    .toSorted((a, b) => (b.rtime_last_played ?? 0) - (a.rtime_last_played ?? 0))
    .slice(0, options.maxAchievementGames)
  const writes: Statement[] = []
  let unlocks = 0
  for (const game of due) {
    const list = await achievements(options.steam, game.appid, options.fetch)
    const id = String(game.appid)
    const earned = (list ?? []).filter((unlock) => unlock.achieved === 1)
    for (const unlock of earned)
      writes.push(
        achievement.bind("steam", `${id}/${unlock.apiname}`, id, unlock.name ?? unlock.apiname, unlock.description ?? null, null, false, unlock.unlocktime),
      )
    unlocks += earned.length
    writes.push(
      db
        .prepare("UPDATE games SET achievements_total = ?, achievements_earned = ?, achievements_checked = ? WHERE source = 'steam' AND game_id = ?")
        .bind(list === null ? null : list.length, list === null ? null : earned.length, game.playtime_forever, id),
    )
  }
  return { writes, events: 0, unlocks, checked: due.length }
}

async function retroGames({ stored, options, event, upsertGame }: Run, account: Account): Promise<Part & { games: number }> {
  const [recent, me] = await Promise.all([recentGames(account), profile(account)])
  const writes: Statement[] = []
  let events = 0
  for (const game of recent) {
    const id = String(game.GameID)
    const at = utc(game.LastPlayed)
    const before = stored.get(`ra:${id}`)
    if (before === undefined || at > (before.last_played ?? 0)) {
      writes.push(event.bind("ra", id, at, null, null, false, me.LastGameID === game.GameID ? me.RichPresenceMsg || null : null))
      events++
    }
    writes.push(upsertGame.bind("ra", id, game.Title, game.ConsoleName, null, at, game.NumPossibleAchievements, game.NumAchieved, options.now))
  }
  return { writes, events, unlocks: 0, games: recent.length }
}

/** RetroAchievements' unlocks from a day before the last run, so those that reach it late still come in; the key keeps them single. */
async function retroUnlocks({ db, options, achievement }: Run, account: Account): Promise<Part> {
  const cursor = await db.prepare("SELECT value FROM state WHERE key = 'ra_unlocks'").first()
  const from = cursor === null ? 0 : Number(text(cursor.value) ?? 0) - 86400
  const earned = await earnedBetween(account, { from, to: options.now })
  const writes = earned.map((unlock) =>
    achievement.bind(
      "ra",
      String(unlock.AchievementID),
      String(unlock.GameID),
      unlock.Title,
      unlock.Description || null,
      unlock.Points,
      unlock.HardcoreMode !== 0,
      utc(unlock.Date),
    ),
  )
  writes.push(
    db.prepare("INSERT INTO state (key, value) VALUES ('ra_unlocks', ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value").bind(String(options.now)),
  )
  return { writes, events: 0, unlocks: earned.length }
}

export async function syncGames(db: Database, options: GamesOptions): Promise<{ events: number; achievements: number }> {
  const run: Run = {
    db,
    options,
    stored: await storedGames(db),
    upsertGame: db.prepare(UPSERT_GAME),
    event: db.prepare(EVENT),
    achievement: db.prepare(ACHIEVEMENT),
  }
  const account: Account = { ...options.ra, fetch: options.fetch }
  const owned = await ownedGames(options.steam, options.fetch)
  const steam = steamGames(run, owned)
  const steamUnlocks = await steamAchievements(run, owned)
  const retro = await retroGames(run, account)
  const retroEarned = await retroUnlocks(run, account)
  const parts = [steam, steamUnlocks, retro, retroEarned]
  await db.batch(parts.flatMap((part) => part.writes))
  const events = parts.reduce((sum, part) => sum + part.events, 0)
  const unlocks = parts.reduce((sum, part) => sum + part.unlocks, 0)
  options.log?.(
    `games: ${owned.length} on Steam, ${retro.games} on RetroAchievements, ${events} play events, ${unlocks} unlocks seen, achievements of ${steamUnlocks.checked} Steam games`,
  )
  return { events, achievements: unlocks }
}
