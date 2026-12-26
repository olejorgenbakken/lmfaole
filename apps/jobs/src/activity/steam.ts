/** Steam's Web API: the library with minutes played, and one game's unlocked achievements. */

import type { Fetch } from "@lmfaole/worker/fetch"
import { at, field, listOf, type Shaped } from "@lmfaole/worker/json"

const API = "https://api.steampowered.com"

const OWNED_GAME = {
  appid: "number",
  name: "string",
  playtime_forever: "number",
  rtime_last_played: "number?",
  playtime_windows_forever: "number?",
  playtime_mac_forever: "number?",
  playtime_linux_forever: "number?",
  playtime_deck_forever: "number?",
} as const
export type OwnedGame = Shaped<typeof OWNED_GAME>

const UNLOCK = { apiname: "string", achieved: "number", unlocktime: "number", name: "string?", description: "string?" } as const
export type Unlock = Shaped<typeof UNLOCK>

/** The Web API key and the SteamID of the account whose games are read. */
export interface SteamAccount {
  key: string
  id: string
}

const PLATFORMS = [
  ["playtime_windows_forever", "Windows"],
  ["playtime_mac_forever", "Mac"],
  ["playtime_linux_forever", "Linux"],
  ["playtime_deck_forever", "Steam Deck"],
] as const

/** The machine a game is played on most: «Windows», «Mac», «Linux» or «Steam Deck»; the first of those on a tie, and null where Steam counts no time on any. */
export function mainPlatform(game: OwnedGame): string | null {
  const minutes = (value: number | null | undefined) => (typeof value === "number" && value > 0 ? value : 0)
  // Steam counts a Deck's time under Linux too: Linux is only what was not on the Deck.
  const deck = minutes(game.playtime_deck_forever)
  let best: string | null = null,
    most = 0
  for (const [key, label] of PLATFORMS) {
    const time = key === "playtime_linux_forever" ? minutes(game[key]) - deck : minutes(game[key])
    if (time > most) [best, most] = [label, time]
  }
  return best
}

export async function ownedGames({ key, id }: SteamAccount, fetch: Fetch): Promise<OwnedGame[]> {
  const response = await fetch(`${API}/IPlayerService/GetOwnedGames/v1/?key=${key}&steamid=${id}&include_appinfo=1&include_played_free_games=1&format=json`)
  if (!response.ok) throw new Error(`Steam GetOwnedGames ${response.status}`)
  return listOf(at(await response.json(), "response", "games"), OWNED_GAME)
}

/** The achievements of one game, or null if it has none (Steam answers 400 for those). */
export async function achievements({ key, id }: SteamAccount, appid: number, fetch: Fetch): Promise<Unlock[] | null> {
  const response = await fetch(`${API}/ISteamUserStats/GetPlayerAchievements/v1/?key=${key}&steamid=${id}&appid=${appid}&l=english`)
  if (response.status === 400 || response.status === 403) return null
  if (!response.ok) throw new Error(`Steam GetPlayerAchievements ${appid} ${response.status}`)
  const stats = field(await response.json(), "playerstats")
  return field(stats, "success") === true ? listOf(field(stats, "achievements"), UNLOCK) : null
}
