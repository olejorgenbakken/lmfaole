/** What a cron job's run does around its parts: wait for all of them and fail the run when one failed (so Vercel's log shows the run as
 *  failed, not the parts that happened to finish), and count the calls the run made. Pure apart from `settle`'s log lines. */

import type { Database, Statement } from "./db.ts"
import type { Fetch } from "./fetch.ts"

/** Waits for every job; each failure is logged, and the run fails (`AggregateError` with `message`) when one did, after the others are done. */
export async function settle(jobs: Promise<unknown>[], message = "sync failed"): Promise<void> {
  const failed = (await Promise.allSettled(jobs)).filter((result) => result.status === "rejected")
  for (const result of failed) console.error(result.reason)
  if (failed.length > 0)
    throw new AggregateError(
      failed.map((result): unknown => result.reason),
      message,
    )
}

/** Counts the calls of a run (a fetch, a query or a batch is one), so the log shows what a run cost the services it asks: the run's
 *  fetch, and `database` for each schema it queries. On Cloudflare this was the 50-subrequest budget; on Vercel it is only a log line,
 *  kept because a run that suddenly asks ten times as much is worth seeing. */
export function counted(fetch: Fetch): { fetch: Fetch; database: (db: Database) => Database; count: () => number } {
  let count = 0
  // The statement each counted one wraps: a batch is handed the database's own statements.
  const raw = new WeakMap<Statement, Statement>()
  const statement = (inner: Statement): Statement => {
    const wrapped: Statement = {
      bind: (...values) => statement(inner.bind(...values)),
      first: () => (count++, inner.first()),
      all: () => (count++, inner.all()),
      run: () => (count++, inner.run()),
    }
    raw.set(wrapped, inner)
    return wrapped
  }
  const database = (db: Database): Database => ({
    prepare: (sql) => statement(db.prepare(sql)),
    batch: (statements) => (count++, db.batch(statements.map((s) => raw.get(s) ?? s))),
  })
  return {
    fetch: (input, init) => (count++, fetch(input, init)),
    database,
    count: () => count,
  }
}
