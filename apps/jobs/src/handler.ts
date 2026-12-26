/** A job as a Vercel function: `api/<job>.ts` is one line of this. Vercel Cron calls the function with a GET and, where `CRON_SECRET`
 *  is set on the project, `Authorization: Bearer <CRON_SECRET>`; anyone else who finds the address must not be able to start a sync
 *  (it writes, and it spends the services' quotas), so the secret is required, not optional. A run answers JSON saying what it did;
 *  a failed run answers 500, which is what Vercel's cron log shows as a failure. */

import { timingSafeEqual } from "node:crypto"

/** Whether the request carries the cron secret. Compared in constant time, as a secret should be; a missing secret refuses everyone,
 *  so a project deployed before its env vars are set fails closed instead of running open. */
export function authorized(request: Request, secret: string | undefined = process.env.CRON_SECRET): boolean {
  if (secret === undefined || secret === "") return false
  const given = Buffer.from(request.headers.get("authorization") ?? "")
  const wanted = Buffer.from(`Bearer ${secret}`)
  return given.length === wanted.length && timingSafeEqual(given, wanted)
}

export function cronHandler(name: string, run: () => Promise<unknown>): (request: Request) => Promise<Response> {
  return async (request) => {
    if (request.method !== "GET") return Response.json({ job: name, error: "only GET" }, { status: 405 })
    if (!authorized(request)) return Response.json({ job: name, error: "unauthorized" }, { status: 401 })
    const started = Date.now()
    try {
      const result = await run()
      console.info(`${name}: done in ${Date.now() - started} ms`)
      return Response.json({ job: name, ok: true, ms: Date.now() - started, result: result ?? null })
    } catch (error) {
      console.error(`${name}: failed`, error)
      return Response.json({ job: name, ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 500 })
    }
  }
}
