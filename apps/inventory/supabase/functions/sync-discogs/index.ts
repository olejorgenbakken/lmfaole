// sync-discogs: Discogs -> metadata.observations.
// Token: Vault `discogs_token` (personal access token from the existing
// lmfaole account). Restricted data: store identity/collection references,
// attribute Discogs, do not mirror the catalogue permanently.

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
  const sql = postgres(required('SUPABASE_DB_URL'), { max: 1, prepare: false, idle_timeout: 5 })
  try {
    const token = await vaultToken(sql, 'discogs_token')
    if (!token) return json({ error: 'not_configured', vault_name: 'discogs_token' }, 501)
    const headers = { 'User-Agent': 'lmfaole-inventory/1.0', Authorization: `Discogs token=${token}` }
    const identity = await fetch('https://api.discogs.com/oauth/identity', { headers })
    if (!identity.ok) return json({ error: `discogs_http_${identity.status}` }, 502)
    const me = (await identity.json()) as { id: number; username: string }
    await store(sql, 'discogs', 'profile', String(me.id), me)
    const collection = await fetch(`https://api.discogs.com/users/${encodeURIComponent(me.username)}/collection/folders/0/releases?per_page=100`, { headers })
    let releases = 0
    if (collection.ok) {
      const body = (await collection.json()) as { releases?: { id: number }[] }
      for (const release of body.releases ?? []) {
        await store(sql, 'discogs', 'collection_release', String(release.id), release)
        releases++
      }
    }
    return json({ ok: true, releases_written: releases, attribution: 'Data provided by Discogs' })
  } finally {
    await sql.end({ timeout: 2 })
  }
})
