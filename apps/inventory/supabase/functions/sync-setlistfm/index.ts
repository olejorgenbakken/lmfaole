// sync-setlistfm: setlist.fm -> metadata.observations.
// Key: Vault `setlistfm_api_key` (free key applied for in the existing
// lmfaole account). Terms: short cache only — store id/url/date, fetch
// songs live. POST {artist:"..."}.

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
  const input = (await request.json().catch(() => ({}))) as { artist?: string }
  if (!input.artist) return json({ error: 'artist_required' }, 400)
  const sql = postgres(required('SUPABASE_DB_URL'), { max: 1, prepare: false, idle_timeout: 5 })
  try {
    const key = await vaultToken(sql, 'setlistfm_api_key')
    if (!key) return json({ error: 'not_configured', vault_name: 'setlistfm_api_key' }, 501)
    const response = await fetch(`https://api.setlist.fm/rest/1.0/search/setlists?artistName=${encodeURIComponent(input.artist)}&p=1`, {
      headers: { 'x-api-key': key, Accept: 'application/json' },
    })
    if (!response.ok) return json({ error: `setlistfm_http_${response.status}` }, 502)
    const payload = (await response.json()) as { setlist?: { id: string; url: string; eventDate: string }[] }
    let written = 0
    for (const item of payload.setlist ?? []) {
      await store(sql, 'setlistfm', 'setlist', item.id, { id: item.id, url: item.url, eventDate: item.eventDate })
      written++
    }
    return json({ ok: true, setlists_written: written })
  } finally {
    await sql.end({ timeout: 2 })
  }
})
