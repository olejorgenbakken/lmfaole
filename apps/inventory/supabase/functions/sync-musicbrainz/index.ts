// sync-musicbrainz: MusicBrainz (no key, CC0, 1 req/s) -> metadata.observations.
// POST {artist:"..."} searches, {mbid:"..."} looks up one artist. UA required by MusicBrainz.

import postgres from 'npm:postgres@3.4.7'
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } })
const required = (n: string) => {
  const v = Deno.env.get(n)
  if (!v) throw new Error(`missing_${n.toLowerCase()}`)
  return v
}
const secretMatches = (g: string | null, e: string) => {
  if (!g || g.length !== e.length) return false
  let d = 0
  for (let i = 0; i < e.length; i++) d |= g.charCodeAt(i) ^ e.charCodeAt(i)
  return d === 0
}
const authorized = (r: Request) => {
  const e = Deno.env.get('SYNC_WORKER_SECRET')
  return !!e && (secretMatches(r.headers.get('x-sync-worker-secret'), e) || secretMatches(r.headers.get('x-sync-secret'), e))
}
async function store(sql: postgres.Sql, source: string, kind: string, id: string, payload: unknown) {
  const text = JSON.stringify(payload)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  await sql`insert into metadata.observations (source,kind,external_id,payload,payload_hash)
  values (${source},${kind},${id},${sql.json(payload as never)},${hash})
  on conflict (source,kind,external_id) do update set payload=excluded.payload,payload_hash=excluded.payload_hash,fetched_at=now()`
}
async function vaultToken(sql: postgres.Sql, name: string) {
  const rows = await sql`select decrypted_secret from vault.decrypted_secrets where name=${name}`
  return rows[0] ? String(rows[0].decrypted_secret) : null
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!authorized(request)) return json({ error: 'unauthorized' }, 401)
  const input = (await request.json().catch(() => ({}))) as { artist?: string; mbid?: string }
  const url = input.mbid
    ? `https://musicbrainz.org/ws/2/artist/${encodeURIComponent(input.mbid)}?fmt=json`
    : `https://musicbrainz.org/ws/2/artist/?query=${encodeURIComponent(`artist:${input.artist ?? ''}`)}&fmt=json&limit=5`
  if (!input.mbid && !input.artist) return json({ error: 'artist_or_mbid_required' }, 400)
  const response = await fetch(url, { headers: { 'User-Agent': 'lmfaole-inventory/1.0 (https://lmfaole.party)', Accept: 'application/json' } })
  if (!response.ok) return json({ error: `musicbrainz_http_${response.status}` }, 502)
  const payload = (await response.json()) as { id?: string; artists?: { id: string }[] }
  const sql = postgres(required('SUPABASE_DB_URL'), { max: 1, prepare: false, idle_timeout: 5 })
  try {
    const artists = input.mbid ? [payload] : (payload.artists ?? [])
    for (const artist of artists) if (artist.id) await store(sql, 'musicbrainz', 'artist', artist.id, artist)
    return json({ ok: true, artists_written: artists.length })
  } finally {
    await sql.end({ timeout: 2 })
  }
})
