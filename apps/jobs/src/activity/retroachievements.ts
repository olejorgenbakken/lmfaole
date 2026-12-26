/** RetroAchievements' Web API: recently played games, the profile's rich presence and unlocks in a period. */

import type { Fetch } from "@lmfaole/worker/fetch"
import { hasShape, listOf, type Shaped } from "@lmfaole/worker/json"

const API = "https://retroachievements.org/API"

const RECENT_GAME = {
  GameID: "number",
  Title: "string",
  ConsoleName: "string",
  LastPlayed: "string",
  NumPossibleAchievements: "number",
  NumAchieved: "number",
  NumAchievedHardcore: "number",
} as const
export type RecentGame = Shaped<typeof RECENT_GAME>

const PROFILE = { LastGameID: "number?", RichPresenceMsg: "string?" } as const
export type Profile = Shaped<typeof PROFILE>

const EARNED = {
  AchievementID: "number",
  GameID: "number",
  Title: "string",
  Description: "string",
  Points: "number",
  HardcoreMode: "number",
  Date: "string",
} as const
export type Earned = Shaped<typeof EARNED>

/** Whose account is asked, with its Web API key, and the fetch to ask with. */
export interface Account {
  user: string
  key: string
  fetch: Fetch
}

/** RetroAchievements writes UTC as `2026-11-23 09:46:34`. */
export const utc = (value: string): number => Date.parse(`${value.replace(" ", "T")}Z`) / 1000

async function ask(endpoint: string, query: Record<string, string>, fetch: Fetch): Promise<unknown> {
  const response = await fetch(`${API}/${endpoint}.php?${new URLSearchParams(query)}`)
  if (!response.ok) throw new Error(`RetroAchievements ${endpoint} ${response.status}`)
  return response.json()
}

export const recentGames = async ({ user, key, fetch }: Account): Promise<RecentGame[]> =>
  listOf(await ask("API_GetUserRecentlyPlayedGames", { u: user, y: key, c: "50" }, fetch), RECENT_GAME)

/** The profile's last game and rich presence; neither, where the answer has no profile. */
export async function profile({ user, key, fetch }: Account): Promise<Profile> {
  const answer = await ask("API_GetUserProfile", { u: user, y: key }, fetch)
  return hasShape(answer, PROFILE) ? answer : {}
}

export const earnedBetween = async ({ user, key, fetch }: Account, { from, to }: { from: number; to: number }): Promise<Earned[]> =>
  listOf(await ask("API_GetAchievementsEarnedBetween", { u: user, y: key, f: String(from), t: String(to) }, fetch), EARNED)
