/** Fills `listens` in the `music` schema from ListenBrainz faster than the cron does, from this machine: oldest first from the stored
 *  cursor, a batch at a time. It stops after `--max <rows>` (80,000 by default, the old D1 daily write budget; Supabase has no such
 *  quota, but a bounded run is still a run that can be repeated) and carries on where it stopped next time.
 *  `SUPABASE_DB_URL=… npm run backfill:activity -- [--max 80000] [--user lmfaole]` */

import { parseArgs } from "node:util"

import { print } from "@lmfaole/worker/env"
import { text } from "@lmfaole/worker/json"

import { schema } from "../src/env.ts"
import { listensAfter, row } from "../src/activity/listenbrainz.ts"
import { UPSERT } from "../src/activity/music.ts"

const { values } = parseArgs({ options: { max: { type: "string", default: "80000" }, user: { type: "string", default: "lmfaole" } } })
const max = Number(values.max)
const music = schema("music")
const upsert = music.prepare(UPSERT)

const stored = await music.prepare("SELECT value FROM state WHERE key = 'cursor'").first()
let cursor = Number(text(stored?.value) ?? 0)
let minTs = cursor
let written = 0

while (written < max) {
  const listens = await listensAfter({ user: values.user, minTs, count: Math.min(1000, max - written) }, fetch)
  if (listens.length === 0) break
  const newest = Math.max(...listens.map((listen) => listen.listened_at))
  cursor = Math.max(cursor, newest)
  // The page and its cursor in one batch: a run cut short never claims listens it did not store.
  await music.batch([
    ...listens.map((listen) => upsert.bind(...row(listen))),
    music.prepare("INSERT INTO state (key, value) VALUES ('cursor', ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value").bind(String(cursor)),
  ])
  written += listens.length
  minTs = newest - 1 > minTs ? newest - 1 : newest
  print(`${written} written, cursor ${new Date(cursor * 1000).toISOString()}`)
  if (listens.length < 1000) break
}
print(written >= max ? `stopped at --max ${max}; run again to carry on` : "up to date")
