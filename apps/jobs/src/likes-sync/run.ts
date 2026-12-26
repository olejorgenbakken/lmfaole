/** The likes-sync job: Mondays at 05:00 UTC (vercel.json) Spotify's new liked songs are loved on Last.fm. It was the `likes-sync`
 *  Worker; its cursor and Spotify's rotated refresh token, which were in KV, are rows in the `jobs` schema's `state` table. */

import { jobFetch } from "@lmfaole/worker/fetch"
import { stateStore } from "@lmfaole/worker/state"

import { need, schema } from "../env.ts"
import { sync, type Result } from "./sync.ts"

export async function runLikesSync(): Promise<Result> {
  const env = need(["SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET", "SPOTIFY_REFRESH_TOKEN", "LASTFM_API_KEY", "LASTFM_API_SECRET", "LASTFM_SESSION_KEY"])
  // The limit was Cloudflare's 50 subrequests a run; it stays, because a week of likes is rarely more and the rest waits safely for
  // the next run, while Last.fm asks for about five calls a second (the pause the backfill script already kept).
  return sync(env, stateStore(schema("jobs")), { limit: 40, noCursor: "start", maxPages: 5, pause: 250, fetch: jobFetch(), log: console.info })
}
