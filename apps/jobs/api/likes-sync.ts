// Vercel Cron, Mondays 05:00 UTC (vercel.json): Spotify's liked songs loved on Last.fm. The work is src/likes-sync/run.ts.
import { cronHandler } from "../src/handler.ts"
import { runLikesSync } from "../src/likes-sync/run.ts"

export default { fetch: cronHandler("likes-sync", runLikesSync) }
