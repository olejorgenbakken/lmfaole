/** The environment a job reads: Vercel's env vars, named in `.env.example` and the README. A missing one fails the run at once, naming
 *  what is missing (never a value), instead of halfway through a sync with a service's 401. */

import { database, type Database } from "@lmfaole/worker/db"

/** The named values, or an error listing the missing names. An empty string is missing: Vercel sets one where a var was cleared. */
export function need<N extends string>(names: readonly N[], env: Record<string, string | undefined> = process.env): Record<N, string> {
  const missing = names.filter((name) => env[name] === undefined || env[name] === "")
  if (missing.length > 0) throw new Error(`missing env: ${missing.join(", ")} (see apps/jobs/.env.example)`)
  const values: Record<string, string> = {}
  for (const name of names) values[name] = env[name] ?? ""
  return values
}

/** One schema of the Supabase project, or an error naming the var: a cron run without a database has nothing to do but fail loudly,
 *  where `database()` itself answers `null` for a caller that can carry on without one (an app rendering a page). */
export function schema(name: string): Database {
  const db = database(name)
  if (db === null) throw new Error(`missing env: SUPABASE_DB_URL (see apps/jobs/.env.example)`)
  return db
}
