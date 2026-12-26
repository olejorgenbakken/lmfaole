/**
 * Where a talk's PDF and PowerPoint live now: the Supabase Storage bucket `presentasjoner`, under `<slug>/<the .pptx's name>.<ending>` — the
 * same keys the R2 bucket had. The endpoint (`download.ts`) never sends the file itself; it sends the visitor to Storage with a redirect, so
 * the bytes never pass through the function. Two ways there, by what the Vercel project's env holds:
 *
 * - **Signed (the way to set up):** `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`, server-side only. The bucket stays private; the server asks
 *   Storage for a signed URL that lives an hour and redirects to it. The service-role key bypasses row-level security, so it is never
 *   `PUBLIC_`-prefixed and never reaches a page.
 * - **Public:** `PRESENTASJONER_PUBLIC_STORAGE_URL`, the bucket's public base
 *   (`https://<project>.supabase.co/storage/v1/object/public/presentasjoner`), for a bucket made public on purpose. No key needed, and no
 *   key held.
 *
 * Neither set is not an error: there is simply nowhere to send the visitor, and the endpoint answers the site's 404, as it did for a file
 * missing from R2. Signed wins where both are set, so making the bucket private again is removing the public variable, not a code change.
 * Pure, with a test; the fetch is `download.ts`'s.
 */

/** The Storage bucket, as it is named in the Supabase dashboard (README, «PowerPoint og PDF til nedlasting»). */
export const BUCKET = 'presentasjoner'

/** For how many seconds a signed URL lives: long enough to start the download, short enough not to be a standing address. */
export const SIGNED_TTL = 3600

/** The env this app reads for downloads, as `process.env` holds it. */
export interface StorageEnv {
  readonly SUPABASE_URL?: string | undefined
  readonly SUPABASE_SERVICE_ROLE_KEY?: string | undefined
  readonly PRESENTASJONER_PUBLIC_STORAGE_URL?: string | undefined
}

/** Where a key can be had: a signed URL to ask Storage for, or a public address to redirect to as it is. */
export type StorageTarget =
  | { kind: 'signed'; supabaseUrl: string; serviceRoleKey: string; key: string; file: string }
  | { kind: 'public'; url: string }

const trimmed = (value: string | undefined): string => (value ?? '').trim().replace(/\/+$/u, '')
const encodedKey = (key: string): string => key.split('/').map(encodeURIComponent).join('/')
const fileOf = (key: string): string => key.slice(key.indexOf('/') + 1)

/** The target for a talk's key (`fileKey` in `deck.ts`), or `null` where the env names nowhere: the endpoint's 404. */
export function storageTarget(env: StorageEnv, key: string): StorageTarget | null {
  const supabaseUrl = trimmed(env.SUPABASE_URL)
  const serviceRoleKey = trimmed(env.SUPABASE_SERVICE_ROLE_KEY)
  if (supabaseUrl !== '' && serviceRoleKey !== '') return { kind: 'signed', supabaseUrl, serviceRoleKey, key, file: fileOf(key) }
  const publicBase = trimmed(env.PRESENTASJONER_PUBLIC_STORAGE_URL)
  if (publicBase !== '') return { kind: 'public', url: `${publicBase}/${encodedKey(key)}?download=${encodeURIComponent(fileOf(key))}` }
  return null
}

/** The request that asks Storage to sign a key: the service-role key in both headers Storage wants, the lifetime in the body. */
export function signRequest(target: Extract<StorageTarget, { kind: 'signed' }>): { url: string; init: RequestInit } {
  return {
    url: `${target.supabaseUrl}/storage/v1/object/sign/${BUCKET}/${encodedKey(target.key)}`,
    init: {
      method: 'POST',
      headers: {
        apikey: target.serviceRoleKey,
        Authorization: `Bearer ${target.serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: SIGNED_TTL }),
    },
  }
}

/**
 * The signed address out of Storage's answer (`{ signedURL: '/object/sign/…' }`), made absolute and told to download under the file's own
 * name; `null` where the answer is not that shape, which the endpoint treats as a missing file rather than sending a visitor to an error.
 */
export function signedUrl(answer: unknown, target: Extract<StorageTarget, { kind: 'signed' }>): string | null {
  if (typeof answer !== 'object' || answer === null || !('signedURL' in answer) || typeof answer.signedURL !== 'string') return null
  const path = answer.signedURL
  if (!path.startsWith('/object/sign/')) return null
  const separator = path.includes('?') ? '&' : '?'
  return `${target.supabaseUrl}/storage/v1${path}${separator}download=${encodeURIComponent(target.file)}`
}
