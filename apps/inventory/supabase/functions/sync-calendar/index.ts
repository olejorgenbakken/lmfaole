// sync-calendar: Google Calendar (primary) -> app_private.external_event_inbox.
//
// Mirrors the deployed sync-gmail shape: invoked by sync-worker (see
// ../README.md for the SOURCE_ENDPOINTS entry the worker still needs),
// authenticated with the shared sync secret header, refresh token read from
// Vault (calendar_refresh_token, falling back to gmail_refresh_token — the
// OAuth consent requested gmail.readonly + calendar.readonly, so one token
// may cover both; if Google answers insufficient_scope, re-consent and store
// a dedicated calendar_refresh_token).
//
// Incremental via google_sync_state.sync_token; HTTP 410 (token expired)
// resets to a full import window. Cancelled events land as
// lifecycle_status='deleted'. Rows use only the inbox columns verified
// live/in-repo (provider, external_id, event_type, lifecycle_status,
// source_updated_at, payload, payload_hash); the full Google event is the
// payload, mirroring gmail.message_imported rows. Full column list:
// ../../queries/external-event-inbox-inspect.sql

import postgres from 'npm:postgres@3.4.7'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const required = (name: string) => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`missing_${name.toLowerCase()}`)
  return value
}

type CalendarEvent = {
  id?: string
  status?: string
  summary?: string
  description?: string
  updated?: string
  start?: { dateTime?: string; date?: string }
  organizer?: { email?: string; displayName?: string }
  [key: string]: unknown
}

type ListResponse = {
  items?: CalendarEvent[]
  nextPageToken?: string
  nextSyncToken?: string
}

async function accessToken(sql: postgres.Sql): Promise<string> {
  const rows = await sql`
    select name, decrypted_secret
    from vault.decrypted_secrets
    where name in ('calendar_refresh_token', 'gmail_refresh_token')
  `
  const byName = new Map(rows.map((r) => [String(r.name), String(r.decrypted_secret)]))
  const refresh = byName.get('calendar_refresh_token') ?? byName.get('gmail_refresh_token')
  if (!refresh) throw new Error('missing_refresh_token')
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: required('GOOGLE_CLIENT_ID'),
      client_secret: required('GOOGLE_CLIENT_SECRET'),
      refresh_token: refresh,
      grant_type: 'refresh_token',
    }),
  })
  if (!response.ok) throw new Error(`google_token_http_${response.status}`)
  const body: { access_token?: string; scope?: string } = await response.json()
  if (!body.access_token) throw new Error('google_token_missing')
  if (body.scope && !body.scope.includes('calendar')) {
    throw new Error('insufficient_scope_calendar')
  }
  return body.access_token
}

async function listEvents(token: string, syncToken: string | null): Promise<{ events: CalendarEvent[]; nextSyncToken: string | null }> {
  const events: CalendarEvent[] = []
  let pageToken: string | undefined
  let nextSyncToken: string | null = null
  for (let page = 0; page < 20; page++) {
    const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events')
    url.searchParams.set('maxResults', '250')
    url.searchParams.set('singleEvents', 'true')
    if (syncToken) url.searchParams.set('syncToken', syncToken)
    else {
      // Full import: last 30 days onward; older history is not inventory.
      url.searchParams.set('timeMin', new Date(Date.now() - 30 * 86400_000).toISOString())
      url.searchParams.set('orderBy', 'startTime')
    }
    if (pageToken) url.searchParams.set('pageToken', pageToken)
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    if (response.status === 410 && syncToken) {
      // Sync token expired: restart as full import.
      return listEvents(token, null)
    }
    if (!response.ok) throw new Error(`calendar_http_${response.status}`)
    const body: ListResponse = await response.json()
    events.push(...(body.items ?? []))
    pageToken = body.nextPageToken
    nextSyncToken = body.nextSyncToken ?? nextSyncToken
    if (!pageToken) break
  }
  return { events, nextSyncToken }
}

// Constant-time compare so the secret cannot be probed byte by byte.
const secretMatches = (given: string | null, expected: string): boolean => {
  if (!given || given.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  const expected = Deno.env.get('SYNC_WORKER_SECRET')
  // The deployed sync-worker sends x-sync-worker-secret; manual invokes use
  // x-sync-secret. Accept either, both checked against SYNC_WORKER_SECRET.
  if (expected && !secretMatches(request.headers.get('x-sync-worker-secret'), expected) && !secretMatches(request.headers.get('x-sync-secret'), expected)) {
    return json({ error: 'unauthorized' }, 401)
  }
  const sql = postgres(required('SUPABASE_DB_URL'), { max: 1, prepare: false, idle_timeout: 5 })
  try {
    await sql`
      update app_private.google_sync_state
      set status = 'syncing', error = null, updated_at = now()
      where provider = 'calendar'
    `
    const state = await sql`
      select sync_token from app_private.google_sync_state where provider = 'calendar'
    `
    const syncToken = state[0]?.sync_token ? String(state[0].sync_token) : null
    const token = await accessToken(sql)
    const { events, nextSyncToken } = await listEvents(token, syncToken)
    // Batched upsert (unique provider+external_id): one statement per 500
    // events instead of select+write per event, which timed out on the
    // full import (~1500 events).
    const rows = []
    for (const event of events) {
      if (!event.id) continue
      const payload = JSON.stringify(event)
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload))
      rows.push({
        provider: 'google_calendar',
        external_id: event.id,
        event_type: 'calendar.event_imported',
        lifecycle_status: event.status === 'cancelled' ? 'deleted' : 'active',
        source_updated_at: event.updated ?? null,
        payload: event,
        payload_hash: [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''),
      })
    }
    let written = 0
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500)
      await sql`
        insert into app_private.external_event_inbox ${sql(chunk, 'provider', 'external_id', 'event_type', 'lifecycle_status', 'source_updated_at', 'payload', 'payload_hash')}
        on conflict (provider, external_id) do update set
          event_type = excluded.event_type,
          lifecycle_status = excluded.lifecycle_status,
          source_updated_at = excluded.source_updated_at,
          payload = excluded.payload,
          payload_hash = excluded.payload_hash,
          updated_at = now()
      `
      written += chunk.length
    }
    await sql`
      update app_private.google_sync_state
      set status = 'idle',
          sync_token = coalesce(${nextSyncToken}, sync_token),
          last_incremental_at = now(),
          last_full_sync_at = case when ${syncToken}::text is null then now()
                                   else last_full_sync_at end,
          import_status = 'complete',
          error = null,
          updated_at = now()
      where provider = 'calendar'
    `
    return json({ ok: true, events_seen: events.length, events_written: written })
  } catch (error) {
    const code = error instanceof Error ? error.message : 'sync_calendar_failed'
    await sql`
      update app_private.google_sync_state
      set status = 'error', error = ${code.slice(0, 200)}, updated_at = now()
      where provider = 'calendar'
    `.catch(() => undefined)
    return json({ error: code }, 502)
  } finally {
    await sql.end({ timeout: 2 })
  }
})
