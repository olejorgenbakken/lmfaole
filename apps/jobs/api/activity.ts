// Vercel Cron, every three hours (vercel.json): listens, loves, games, watches into Supabase. The work is src/activity/run.ts.
import { cronHandler } from "../src/handler.ts"
import { runActivity } from "../src/activity/run.ts"

export default { fetch: cronHandler("activity", runActivity) }
