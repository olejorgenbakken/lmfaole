/**
 * `npm run backfill:likes -- <env files>`: loves every liked song on Last.fm from this machine (no per-run limit), then leaves the cursor
 * in the `jobs` schema's `state` table, so the weekly runs go on from there. Run it once, after the first deploy. The env files hold
 * likes-sync's secrets and `SUPABASE_DB_URL`; without a stored cursor it starts from the oldest liked song, with one it does what a
 * run does, unlimited.
 */

import { stateStore } from "@lmfaole/worker/state"

import { schema } from "../src/env.ts"
import { sync } from "../src/likes-sync/sync.ts"
import { need, print, readEnvFiles, SECRETS } from "./env.ts"

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error("usage: npm run backfill:likes -- <env files>")
  process.exit(2)
}
const values = readEnvFiles(files)
const env = need(values, SECRETS)
// The script is run by hand, so the database URL may come from the env files rather than the shell.
const url = values.get("SUPABASE_DB_URL")
if (url !== undefined) process.env.SUPABASE_DB_URL ??= url

const result = await sync(env, stateStore(schema("jobs")), { limit: Infinity, noCursor: "all", maxPages: 1000, pause: 250, fetch, log: print })
print(`cursor now ${result.cursor ?? "none"}`)
