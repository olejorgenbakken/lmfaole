// What a ListenBrainz listen becomes: the row `music.ts` writes, in its columns' order, with what players send in different places read the
// same way (Spotify's address or its URI, the duration in ms or s, the MusicBrainz ids mapped or as sent). And how the listens are asked for.
import assert from "node:assert/strict"
import { test } from "node:test"

import { fakeFetch } from "@lmfaole/worker/testing"

import { type Listen, listensAfter, row } from "./listenbrainz.ts"
import { UPSERT } from "./music.ts"
import { database } from "./testing.ts"

const listen = (meta: Partial<Listen["track_metadata"]> = {}, more: Partial<Listen> = {}): Listen => ({
  listened_at: 1_700_000_000,
  track_metadata: { artist_name: "a-ha", track_name: "Take On Me", ...meta },
  ...more,
})

test("a bare listen is its time, artist and track, and nothing else", () => {
  assert.deepEqual(row(listen()), [1_700_000_000, "a-ha", "Take On Me", null, null, null, null, null, null, null, null, null])
})

test("a mapped listen: the album, Spotify's address as a URI, the duration, MusicBrainz's ids, the client and ListenBrainz's own ids", () => {
  const mapped = listen(
    {
      release_name: "Hunting High and Low",
      additional_info: { spotify_id: "https://open.spotify.com/track/2WfaOiMkCvy7F5fcp2zZ8L", duration_ms: 225_280, submission_client: "Pano Scrobbler" },
      mbid_mapping: { recording_mbid: "r", release_mbid: "rel", artist_mbids: ["a1", "a2"] },
    },
    { recording_msid: "msid", inserted_at: 1_700_000_100 },
  )
  assert.deepEqual(row(mapped), [
    1_700_000_000,
    "a-ha",
    "Take On Me",
    "Hunting High and Low",
    225_280,
    "spotify:track:2WfaOiMkCvy7F5fcp2zZ8L",
    "r",
    "rel",
    '["a1","a2"]',
    "Pano Scrobbler",
    "msid",
    1_700_000_100,
  ])
})

test("without a mapping, what the player sent: the duration in seconds, its MusicBrainz ids, its media player", () => {
  const sent = row(
    listen({
      release_name: "",
      additional_info: { duration: 225, recording_mbid: "r", release_mbid: "", artist_mbids: ["a1"], media_player: "Spotify", spotify_id: "" },
    }),
  )
  assert.deepEqual(sent.slice(3, 10), [null, 225_000, null, "r", null, '["a1"]', "Spotify"])
  // An empty list of artists is none.
  assert.equal(row(listen({ mbid_mapping: { artist_mbids: [] } }))[8], null)
})

test("a row fits the UPSERT of the real `listens` table", async () => {
  const { db, sqlite } = database("music")
  await db
    .prepare(UPSERT)
    .bind(...row(listen({ release_name: "Hunting High and Low" })))
    .run()
  assert.deepEqual(
    { ...sqlite.prepare("SELECT listened_at, artist, track, album FROM listens").get() },
    {
      listened_at: 1_700_000_000,
      artist: "a-ha",
      track: "Take On Me",
      album: "Hunting High and Low",
    },
  )
})

test("the listens after a time are asked for by user and count, and a failed answer says what ListenBrainz said", async () => {
  const { fetch, calls } = fakeFetch([
    [(c) => c.url.includes("/user/o%20le/"), () => ({ payload: { listens: [listen()] } })],
    [() => true, () => new Response("Too many requests", { status: 429 })],
  ])
  assert.deepEqual(await listensAfter({ user: "o le", minTs: 1000, count: 50 }, fetch), [listen()])
  assert.equal(calls[0]?.url, "https://api.listenbrainz.org/1/user/o%20le/listens?min_ts=1000&count=50")
  assert.equal(calls[0]?.headers["User-Agent"], "listens (lmfaole.party)")
  await assert.rejects(listensAfter({ user: "other", minTs: 0, count: 1 }, fetch), /ListenBrainz 429: Too many requests/)
})
