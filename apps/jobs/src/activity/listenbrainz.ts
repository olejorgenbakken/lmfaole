/** ListenBrainz's listens and the row each becomes. */

import type { Fetch } from "@lmfaole/worker/fetch"
import { at, type Fields, field, hasShape, isFields, list } from "@lmfaole/worker/json"

export interface Listen {
  listened_at: number
  inserted_at?: number | null
  recording_msid?: string | null
  track_metadata: {
    artist_name: string
    track_name: string
    release_name?: string | null
    additional_info?: Fields
    mbid_mapping?: { recording_mbid?: string | null; release_mbid?: string | null; artist_mbids?: readonly string[] }
  }
}

const LISTEN = { listened_at: "number", inserted_at: "number?", recording_msid: "string?" } as const
const METADATA = { artist_name: "string", track_name: "string", release_name: "string?" } as const
const MAPPING = { recording_mbid: "string?", release_mbid: "string?" } as const

const strings = (value: unknown): boolean => Array.isArray(value) && value.every((item) => typeof item === "string")

function isMapping(value: unknown): boolean {
  if (value === undefined) return true
  const mbids = field(value, "artist_mbids")
  return hasShape(value, MAPPING) && (mbids === undefined || strings(mbids))
}

/** Whether `value` is a listen as ListenBrainz sends one, as far as its row reads it. */
function isListen(value: unknown): value is Listen {
  const metadata = field(value, "track_metadata")
  const info = field(metadata, "additional_info")
  return hasShape(value, LISTEN) && hasShape(metadata, METADATA) && (info === undefined || isFields(info)) && isMapping(field(metadata, "mbid_mapping"))
}

/** The `count` oldest listens after `minTs` (newest first, as ListenBrainz sends them). */
export async function listensAfter({ user, minTs, count }: { user: string; minTs: number; count: number }, fetch: Fetch): Promise<Listen[]> {
  const url = `https://api.listenbrainz.org/1/user/${encodeURIComponent(user)}/listens?min_ts=${minTs}&count=${count}`
  const response = await fetch(url, { headers: { "User-Agent": "listens (lmfaole.party)" } })
  if (!response.ok) throw new Error(`ListenBrainz ${response.status}: ${(await response.text()).slice(0, 200)}`)
  return list(at(await response.json(), "payload", "listens")).filter(isListen)
}

const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null)

/** How long the track is, in ms; players send it as `duration_ms` or as seconds in `duration`. */
function durationOf(info: Fields): number | null {
  if (typeof info["duration_ms"] === "number") return info["duration_ms"]
  return typeof info["duration"] === "number" ? info["duration"] * 1000 : null
}

const artistMbidsOf = (listen: Listen, info: Fields): readonly unknown[] | null =>
  listen.track_metadata.mbid_mapping?.artist_mbids ?? (Array.isArray(info["artist_mbids"]) ? info["artist_mbids"] : null)

/** The recording's and the release's MusicBrainz ids, and the artists' as JSON: from the mapping ListenBrainz made, else from what the player sent. */
function mbidsOf(listen: Listen, info: Fields): [string | null, string | null, string | null] {
  const mapping = listen.track_metadata.mbid_mapping ?? {}
  const artistMbids = artistMbidsOf(listen, info)
  return [
    text(mapping.recording_mbid) ?? text(info["recording_mbid"]),
    text(mapping.release_mbid) ?? text(info["release_mbid"]),
    artistMbids !== null && artistMbids.length > 0 ? JSON.stringify(artistMbids) : null,
  ]
}

export function row(listen: Listen): unknown[] {
  const meta = listen.track_metadata
  const info = meta.additional_info ?? {}
  const spotify = text(info["spotify_id"])?.replace(/^https:\/\/open\.spotify\.com\/track\//, "spotify:track:") ?? null
  const duration = durationOf(info)
  return [
    listen.listened_at,
    meta.artist_name,
    meta.track_name,
    text(meta.release_name),
    duration,
    spotify,
    ...mbidsOf(listen, info),
    text(info["submission_client"]) ?? text(info["media_player"]),
    listen.recording_msid ?? null,
    listen.inserted_at ?? null,
  ]
}
