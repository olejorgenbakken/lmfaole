// gmail-oauth-setup: one-time Google OAuth consent that (re)stores the
// refresh token sync-gmail and sync-calendar read from Vault.
//
// Why: the original consent only granted gmail.readonly, so sync-calendar
// fails with insufficient authentication scopes, and the OAuth app is still
// in Testing (refresh tokens expire ~7 days). This function requests
// gmail.readonly + calendar.readonly + contacts.readonly with access_type=offline and
// prompt=consent, then stores the refresh token as both
// calendar_refresh_token and gmail_refresh_token in Vault. The token value
// is never shown, logged, or returned.
//
// Auth guard: JWT verification is off (Google redirects a browser here),
// so the start route requires ?key=<SYNC_WORKER_SECRET> and fails closed
// when that secret is unset. The OAuth `state` is an HMAC of a timestamp
// keyed by the same secret, verified on callback (10-minute window), so
// the callback cannot be driven without first passing the start guard.
// The Google account that consents is whichever account the browser is
// signed in as — open the start URL signed in as the owner.
//
// Deploy: see ../README.md. The redirect URI below must be registered on
// the Google OAuth client (project olejorgen) exactly as written.

import postgres from 'npm:postgres@3.4.7'

const REDIRECT_URI = 'https://ltmvtfwthmztbehpvgyn.supabase.co/functions/v1/gmail-oauth-setup/callback'
const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/contacts.readonly',
].join(' ')

const required = (name: string) => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`missing_${name.toLowerCase()}`)
  return value
}

const page = (title: string, body: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="nb"><meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width, initial-scale=1">` +
      `<title>${title}</title>` +
      `<body style="font-family:system-ui,sans-serif;margin:3rem auto;max-width:32rem;padding:0 1rem;line-height:1.5">` +
      `<h1 style="font-size:1.25rem">${title}</h1><p>${body}</p></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message))
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function makeState(secret: string): Promise<string> {
  const issued = String(Date.now())
  return `${issued}.${await hmac(secret, issued)}`
}

async function validState(secret: string, state: string | null): Promise<boolean> {
  if (!state) return false
  const [issued, signature] = state.split('.')
  if (!issued || !signature) return false
  if (Math.abs(Date.now() - Number(issued)) > 10 * 60_000) return false
  return signature === (await hmac(secret, issued))
}

async function storeRefreshToken(sql: postgres.Sql, refreshToken: string): Promise<void> {
  for (const name of ['calendar_refresh_token', 'gmail_refresh_token', 'contacts_refresh_token']) {
    const existing = await sql`select id from vault.secrets where name = ${name}`
    if (existing.length) {
      await sql`select vault.update_secret(${existing[0].id}, ${refreshToken})`
    } else {
      await sql`select vault.create_secret(${refreshToken}, ${name})`
    }
  }
}

Deno.serve(async (request) => {
  const url = new URL(request.url)
  const secret = Deno.env.get('SYNC_WORKER_SECRET')
  if (!secret) return page('Ikke konfigurert', 'SYNC_WORKER_SECRET mangler.', 500)

  if (url.pathname.endsWith('/callback')) {
    if (!(await validState(secret, url.searchParams.get('state')))) {
      return page('Ugyldig forespørsel', 'State mangler eller er utløpt. Start på nytt.', 400)
    }
    const error = url.searchParams.get('error')
    if (error) return page('Avbrutt', `Google svarte: ${error}`, 400)
    const code = url.searchParams.get('code')
    if (!code) return page('Mangler kode', 'Google sendte ingen autorisasjonskode.', 400)

    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: required('GOOGLE_CLIENT_ID'),
        client_secret: required('GOOGLE_CLIENT_SECRET'),
        code,
        grant_type: 'authorization_code',
        redirect_uri: REDIRECT_URI,
      }),
    })
    if (!tokenResponse.ok) {
      return page('Token-utveksling feilet', `Google svarte HTTP ${tokenResponse.status}.`, 502)
    }
    const token: { refresh_token?: string; scope?: string } = await tokenResponse.json()
    if (!token.refresh_token) {
      return page('Ingen refresh-token', 'Google ga ingen refresh-token. Prøv igjen — prompt=consent skal tvinge en ny.', 502)
    }
    if (token.scope && (!token.scope.includes('gmail') || !token.scope.includes('calendar') || !token.scope.includes('contacts'))) {
      return page('Mangler scope', `Tokenet dekker ikke alle scopes: ${token.scope}`, 502)
    }

    const sql = postgres(required('SUPABASE_DB_URL'), { max: 1, prepare: false, idle_timeout: 5 })
    try {
      await storeRefreshToken(sql, token.refresh_token)
    } finally {
      await sql.end({ timeout: 2 })
    }
    return page(
      'Ferdig',
      'Refresh-token lagret i Vault som calendar_refresh_token, gmail_refresh_token og contacts_refresh_token. ' +
        'Gmail-, Calendar- og Contacts-sync bruker den fra neste kjøring. Du kan lukke fanen.',
    )
  }

  // Start route: owner-only via the shared secret.
  if (url.searchParams.get('key') !== secret) {
    return page('Ingen tilgang', 'Krever ?key= med SYNC_WORKER_SECRET.', 401)
  }
  const consent = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  consent.searchParams.set('client_id', required('GOOGLE_CLIENT_ID'))
  consent.searchParams.set('redirect_uri', REDIRECT_URI)
  consent.searchParams.set('response_type', 'code')
  consent.searchParams.set('scope', SCOPES)
  consent.searchParams.set('access_type', 'offline')
  consent.searchParams.set('prompt', 'consent')
  consent.searchParams.set('state', await makeState(secret))
  return Response.redirect(consent.toString(), 302)
})
