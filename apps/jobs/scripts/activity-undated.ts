/** Puts a Last.fm account's undated scrobbles (sent with seconds since 1970 as their time) into `undated_listens` in the `music`
 *  schema. `SUPABASE_DB_URL=… npm run undated -- <source> <user.getrecenttracks page.json…>`; running it again changes nothing. */

import { readFileSync } from "node:fs"

import { print } from "@lmfaole/worker/env"
import { at, list, text } from "@lmfaole/worker/json"

import { schema } from "../src/env.ts"

const [source, ...files] = process.argv.slice(2)
if (source === undefined || files.length === 0) {
  console.error("usage: npm run undated -- <source> <page.json…>")
  process.exit(2)
}

// Anything before ListenBrainz's earliest allowed time (October 2002) is not a real time.
const EARLIEST = 1033430400
const scrobbles = files.flatMap((file) => list(at(JSON.parse(readFileSync(file, "utf8")), "recenttracks", "track")))
const undated = scrobbles.filter((s) => text(at(s, "date", "uts")) !== undefined && Number(at(s, "date", "uts")) < EARLIEST)

const music = schema("music")
const insert = music.prepare(
  "INSERT INTO undated_listens (source, position, artist, track, album, mbid) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (source, position) DO NOTHING",
)
await music.batch(
  undated.map((s) =>
    insert.bind(
      source,
      Number(at(s, "date", "uts")),
      text(at(s, "artist", "#text")) ?? null,
      text(at(s, "name")) ?? null,
      text(at(s, "album", "#text")) ?? null,
      text(at(s, "mbid")) ?? null,
    ),
  ),
)
print(`${undated.length} undated scrobbles from ${source}`)
