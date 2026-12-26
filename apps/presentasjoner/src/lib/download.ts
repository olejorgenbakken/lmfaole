// The endpoints that send a talk's file: the PDF and the PowerPoint are the same answer with another format, so they are the same code, each
// endpoint naming only the format it is for. The file lives in the Supabase Storage bucket `presentasjoner` (`storage.ts`); the endpoint
// redirects there — to a signed URL asked for with the service-role key, or to the bucket's public address — so the bytes never pass through
// the function. Where the env names nowhere, or Storage cannot sign the key (the file is not uploaded yet), the answer is the site's 404
// page, as it was for a file missing from R2.
import type { APIRoute } from 'astro'

import { TALKS } from './content'
import { fileKey, type DownloadFormat } from './deck'
import { signRequest, signedUrl, storageTarget } from './storage'

/** A redirect to Storage. A signed address is one visitor's for an hour, so no shared cache may keep the redirect itself. */
const redirect = (url: string, shared: boolean): Response =>
  new Response(null, {
    status: 302,
    headers: { Location: url, 'Cache-Control': shared ? 'public, max-age=3600' : 'private, no-store' },
  })

/**
 * `GET` and `HEAD` for `/<slug>/<file>.<format>`: the talk's own file in that one format, as a download from Storage. Only a talk in
 * `content/` and its own name can be asked for (`fileKey`), never another key of the bucket; one that cannot be had is the site's 404 page.
 */
export function downloadRoutes(format: DownloadFormat): { GET: APIRoute; HEAD: APIRoute } {
  const answer: APIRoute = async ({ params, rewrite }) => {
    const missing = (): Promise<Response> => rewrite(`${import.meta.env.BASE_URL}404/`)
    const key = fileKey(TALKS, { slug: params.slug, file: params.file }, format)
    if (key === null) return missing()
    const target = storageTarget(process.env, key)
    if (target === null) return missing()
    if (target.kind === 'public') return redirect(target.url, true)
    const request = signRequest(target)
    const signed = await fetch(request.url, request.init).catch(() => null)
    if (signed === null || !signed.ok) {
      console.error(`presentasjoner: could not sign ${key} in Supabase Storage`, signed?.status ?? 'no answer')
      return missing()
    }
    const url = signedUrl(await signed.json().catch(() => null), target)
    return url === null ? missing() : redirect(url, false)
  }
  return { GET: answer, HEAD: answer }
}
