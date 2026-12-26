/** Postgres in Supabase behind the small interface the jobs (and, at merge, the apps through `@lmfaole/web/db`, which should re-export this file
 *  rather than keep a second copy) already write against: `prepare(sql).bind(…).all()/first()/run()` and `batch(…)`, with `?` placeholders, so a
 *  sync's SQL reads the same in a test's fake (`fakeDatabase` in `testing.ts`) as in production. One `database(schema)` is one schema of the one
 *  Supabase project (`music`, `watching`, `gameplay`, `site`, `jobs`): the schema is the connection's `search_path`, so no statement qualifies a
 *  table and a statement cannot reach another schema's tables by accident. Pure apart from the queries themselves. */

import postgres from "postgres"

import { at } from "./json.ts"

/** A row as Postgres gives it: its columns are read with `@lmfaole/worker/json` (`text`, `count`), never asserted to a type. */
export type Row = Readonly<Record<string, unknown>>

export interface Statement {
  bind(...values: readonly unknown[]): Statement
  first(): Promise<Row | null>
  all(): Promise<{ readonly results: readonly Row[] }>
  run(): Promise<unknown>
}

export interface Database {
  prepare(sql: string): Statement
  /** Every statement in one transaction, in order: all of them or none, as D1's batch was. */
  batch(statements: readonly Statement[]): Promise<readonly unknown[]>
}

/** The rows a batch wrote (`meta.rows_written` of each answer, as D1 reported it; here Postgres' own count of the rows a statement changed). */
export function rowsWritten(results: readonly unknown[]): number {
  let sum = 0
  for (const result of results) {
    const written = at(result, "meta", "rows_written")
    if (typeof written === "number") sum += written
  }
  return sum
}

/** `?` placeholders as Postgres' `$1`, `$2`, …: a `?` inside a string or a quoted name is text, not a placeholder, so it is left alone. */
export function numbered(sql: string): string {
  let next = 0
  return sql.replaceAll(/'(?:[^']|'')*'|"(?:[^"]|"")*"|\?/gu, (found) => (found === "?" ? `$${++next}` : found))
}

type Client = ReturnType<typeof postgres>

/** One client per schema, kept for the life of the function instance: Vercel reuses a warm instance between cron runs, and a new pool per run
 *  would spend its time connecting. Keyed by schema and URL, so a test (or a changed env) never gets another database's client. */
const clients = new Map<string, Client>()

function client(schema: string, url: string): Client {
  const key = `${schema}\n${url}`
  const kept = clients.get(key)
  if (kept !== undefined) return kept
  const made = postgres(url, {
    // Supabase's pooler in transaction mode (port 6543, what SUPABASE_DB_URL should be on Vercel) cannot keep named prepared statements
    // between transactions, so none are made; the direct connection works the same way, only slower to prepare.
    prepare: false,
    // A cron run is one job at a time and its batches are one transaction each, so a small pool is enough and leaves the project's
    // connections to the apps.
    max: 5,
    // A warm instance may sit idle between runs for hours; a connection closed by the pooler meanwhile must not fail the next run.
    idle_timeout: 20,
    // The schema as search_path: a startup parameter, which the direct connection and Supabase's pooler both honour (the pooler
    // tracks it per client). The cutover check in apps/jobs' README verifies rows land in the schema, not in public.
    connection: { search_path: `"${schema}", public` },
    types: {
      // Epoch seconds and counts are stored as bigint where SQLite's INTEGER was, and read back as numbers everywhere (`count()` in
      // json.ts): postgres.js would give a string for int8, which every reader would have to convert. Nothing stored is near 2^53.
      bigint: { to: 20, from: [20], serialize: String, parse: Number },
      // A REAL column converted to numeric (a rating, hours) likewise reads as the number it was in SQLite, not a string.
      numeric: { to: 1700, from: [1700], serialize: String, parse: Number },
    },
  })
  clients.set(key, made)
  return made
}

/** A value a statement binds: what the jobs store (text, epoch seconds and counts, boolean flags, and none). Anything else is a
 *  mistake in the caller, said at bind time rather than by Postgres mid-batch. */
type Value = string | number | boolean | null

/** What a statement is, under the interface: its SQL (already numbered) and its bound values. A batch is handed the statements a
 *  `prepare` made, so it looks them up here rather than trusting a statement of another database. */
interface Bound {
  readonly sql: string
  readonly values: readonly Value[]
}

function boundValue(given: unknown): Value {
  if (given === null || typeof given === "string" || typeof given === "number" || typeof given === "boolean") return given
  throw new TypeError(`not a value the database binds: ${String(given)}`)
}

/**
 * The database of one schema, or `null` where there is none to talk to (`SUPABASE_DB_URL` unset: a local run or a preview without the
 * secret), so a caller can say so instead of failing inside a query. The schema name is checked, not escaped into the `search_path`:
 * it is written in code, never read from a request, and anything but a plain name is a mistake worth stopping on.
 */
export function database(schema: string, url: string | undefined = process.env.SUPABASE_DB_URL): Database | null {
  if (url === undefined || url === "") return null
  if (!/^[a-z_][a-z0-9_]*$/u.test(schema)) throw new Error(`not a schema name: ${schema}`)
  const sql = client(schema, url)
  const sources = new WeakMap<Statement, Bound>()
  const ask = async (bound: Bound, runOn: Pick<Client, "unsafe"> = sql): Promise<{ results: Row[]; meta: { rows_written: number } }> => {
    const rows = await runOn.unsafe(bound.sql, [...bound.values])
    return { results: [...rows], meta: { rows_written: rows.count ?? 0 } }
  }
  const statement = (bound: Bound): Statement => {
    const made: Statement = {
      bind: (...values) => statement({ sql: bound.sql, values: values.map(boundValue) }),
      first: async () => (await ask(bound)).results[0] ?? null,
      all: async () => ({ results: (await ask(bound)).results }),
      run: async () => ask(bound),
    }
    sources.set(made, bound)
    return made
  }
  return {
    prepare: (text) => statement({ sql: numbered(text), values: [] }),
    batch: async (statements) => {
      const bounds = statements.map((s) => {
        const bound = sources.get(s)
        if (bound === undefined) throw new Error("a statement of another database in the batch")
        return bound
      })
      // One transaction, as D1's batch was: a sync that fails halfway leaves the tables as they were, and its cursor with them.
      return sql.begin(async (tx) => {
        const results: unknown[] = []
        for (const bound of bounds) results.push(await ask(bound, tx))
        return results
      })
    },
  }
}
