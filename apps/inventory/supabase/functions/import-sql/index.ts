// import-sql: TEMPORARY one-off data import (D1 -> Supabase cutover).
//
// Why: the SQL editor cannot take file uploads and the import dumps are
// too large to paste (music-pg.sql ~43 MB). This function downloads a
// dump from a private Storage bucket and executes it against the
// database. The dumps are idempotent (on conflict do nothing), so a
// re-run after a timeout is safe.
//
// Auth guard: JWT verification is off, so every request must carry
// x-sync-secret matching SYNC_WORKER_SECRET; fails closed when unset.
// This executes arbitrary SQL from Storage — delete the function (and
// the bucket objects) as soon as the import is verified.
//
// Deploy: see ../README.md.

import postgres from 'npm:postgres@3.4.7'

const required = (name: string) => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`missing_${name.toLowerCase()}`)
  return value
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

// Constant-time compare so the secret cannot be probed byte by byte.
const secretMatches = (given: string | null, expected: string): boolean => {
  if (!given || given.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

Deno.serve(async (request) => {
  const secret = Deno.env.get('SYNC_WORKER_SECRET')
  if (!secret) return json({ ok: false, error: 'not_configured' }, 500)
  if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405)
  if (!secretMatches(request.headers.get('x-sync-secret'), secret)) {
    return json({ ok: false, error: 'unauthorized' }, 401)
  }

  let bucket: unknown
  let path: unknown
  try {
    ;({ bucket, path } = await request.json())
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400)
  }
  if (
    typeof bucket !== 'string' ||
    typeof path !== 'string' ||
    !/^[a-z0-9][a-z0-9_-]*$/.test(bucket) ||
    !path.endsWith('.sql') ||
    path.includes('..') ||
    path.startsWith('/')
  ) {
    return json({ ok: false, error: 'invalid_bucket_or_path' }, 400)
  }

  const serviceKey = required('SUPABASE_SERVICE_ROLE_KEY')
  const objectUrl = `${required('SUPABASE_URL')}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`
  const download = await fetch(objectUrl, {
    headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey },
  })
  if (!download.ok) return json({ ok: false, error: `storage_http_${download.status}` }, 502)
  const sqlText = await download.text()
  const bytes = new TextEncoder().encode(sqlText).length
  if (!sqlText.trim()) return json({ ok: false, error: 'empty_file', bytes }, 400)

  const sql = postgres(required('SUPABASE_DB_URL'), { max: 1, prepare: false, idle_timeout: 5 })
  try {
    await sql.unsafe(sqlText)
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : 'sql_failed', bytes }, 500)
  } finally {
    await sql.end({ timeout: 2 })
  }
  return json({ ok: true, bytes })
})
