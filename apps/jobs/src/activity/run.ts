/** The activity job: every three hours (vercel.json) it copies, each into its Supabase schema: new listens from ListenBrainz and loves
 *  from Last.fm (`music`), what was played on Steam and RetroAchievements (`gameplay`), what was watched and rated on Trakt and the
 *  Letterboxd diary (`watching`). It was the `activity` Worker; the read-only API it also answered is `api.ts` here, not routed by this
 *  app (the apps read the schemas themselves). */

import { jobFetch } from "@lmfaole/worker/fetch"
import { settle } from "@lmfaole/worker/scheduled"

import { need, schema } from "../env.ts"
import { syncGames } from "./games.ts"
import { syncLetterboxd } from "./letterboxd.ts"
import { syncLoves } from "./loves.ts"
import { sync } from "./music.ts"
import { syncTrakt } from "./trakt.ts"

export async function runActivity(now: number = Math.floor(Date.now() / 1000)): Promise<void> {
  const env = need(["LASTFM_API_KEY", "TRAKT_CLIENT_ID", "STEAM_API_KEY", "STEAM_ID", "RA_USER", "RA_API_KEY"])
  const music = schema("music")
  const gameplay = schema("gameplay")
  const watching = schema("watching")
  // Last.fm answers 500 now and then; two retries of a failing source are cheaper than a run that waits three hours to try again.
  const fetcher = jobFetch({ timeout: 15000, retries: 2 })
  // The usernames were the Worker's vars; they are not secrets and do not change, so they stay in code, with an env override for a
  // test account. Every part runs to the end even where another fails (`settle`), and the run fails if any part did.
  await settle([
    sync(music, { user: process.env.LISTENBRAINZ_USER ?? "lmfaole", pageSize: 500, maxPages: 2, overlap: 3 * 86400, now, fetch: fetcher, log: console.info }),
    syncLoves(music, {
      user: process.env.LASTFM_USER ?? "snowpony69",
      key: env.LASTFM_API_KEY,
      fetch: fetcher,
      pageSize: 500,
      maxPages: 2,
      backfillPages: 2,
      log: console.info,
    }),
    syncGames(gameplay, {
      steam: { key: env.STEAM_API_KEY, id: env.STEAM_ID },
      ra: { user: env.RA_USER, key: env.RA_API_KEY },
      fetch: fetcher,
      now,
      maxAchievementGames: 8,
      log: console.info,
    }),
    syncLetterboxd(watching, { user: process.env.LETTERBOXD_USER ?? "lmfaole", fetch: fetcher, log: console.info }),
    syncTrakt(watching, {
      user: process.env.TRAKT_USER ?? "lmfaole",
      clientId: env.TRAKT_CLIENT_ID,
      fetch: fetcher,
      now,
      pageSize: 250,
      backfillPages: 2,
      log: console.info,
    }),
  ])
}
