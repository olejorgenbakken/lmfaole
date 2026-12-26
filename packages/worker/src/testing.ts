/** Stand-ins for the tests (`node --test`), never for a job: they read files and use `node:sqlite`. The database as SQLite in memory made
 *  from the real migrations, and fetch answering from a table of addresses. The jobs write Postgres; the fake translates the few places
 *  Postgres and SQLite spell the same thing differently (`sqliteSql`), so a test runs the statement the job sends, not a copy of it. */

import { readdirSync, readFileSync } from "node:fs"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"

import type { Row } from "./db.ts"
import type { Fetch } from "./fetch.ts"

/** An in-memory SQLite with every migration (`*.sql`) in `migrations` applied in order (none with `migrated` false: the database before the migration). */
export function migratedSqlite(migrations: URL, migrated = true): DatabaseSync {
  const db = new DatabaseSync(":memory:")
  if (migrated) for (const file of readdirSync(migrations).toSorted()) if (file.endsWith(".sql")) db.exec(readFileSync(new URL(file, migrations), "utf8"))
  return db
}

/** What a batch answers for each statement: the rows it read, and the rows it wrote (changed rows, here and in Postgres). */
export interface BatchResult {
  results: Row[]
  meta: { rows_written: number }
}

export interface SqliteStatement {
  bind(...values: unknown[]): SqliteStatement
  first(): Promise<Row | null>
  all(): Promise<{ results: Row[] }>
  run(): Promise<{ changes: number | bigint; lastInsertRowid: number | bigint }>
}

/** The database over a SQLite: a `Database` of `@lmfaole/worker/db` (and, until the apps move, of `@lmfaole/web/d1`). */
export interface SqliteD1 {
  prepare(sql: string): SqliteStatement
  /** Like D1: in order, all or nothing. */
  batch(statements: SqliteStatement[]): Promise<BatchResult[]>
}

/** A bound value as SQLite takes it; Postgres refuses anything else too. A boolean flag is 0/1 here, as the D1
 *  migrations the fake is made from store it; Postgres takes the boolean itself. */
function sqlValue(value: unknown): SQLInputValue {
  if (typeof value === "boolean") return value ? 1 : 0
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "bigint" || value instanceof Uint8Array) return value
  throw new TypeError(`not a value the database binds: ${String(value)}`)
}

/**
 * The Postgres a job writes, as the SQLite of a test says it. Only spelling: `EXCLUDED`, `IS DISTINCT FROM`, a cast, the JSON array a
 * `NOT IN` reads, and the year of an epoch. Anything beyond spelling belongs in the job's SQL as Postgres, and a test that needs it
 * needs a real Postgres, not a bigger translation here.
 */
export function sqliteSql(sql: string): string {
  return (
    sql
      .replaceAll("EXCLUDED.", "excluded.")
      .replaceAll("IS NOT DISTINCT FROM", "IS")
      .replaceAll("IS DISTINCT FROM", "IS NOT")
      .replaceAll("jsonb_array_elements_text(?::jsonb)", "json_each(?)")
      .replaceAll(/to_char\(to_timestamp\((\w+)\)(?:, 'YYYY')?\)/gu, "strftime('%Y', $1, 'unixepoch')")
      .replaceAll(/\?::\w+/gu, "?")
      // Postgres infers the lower() unique index; SQLite's key is the COLLATE NOCASE column itself.
      .replaceAll("ON CONFLICT (listened_at, lower(artist), lower(track))", "ON CONFLICT (listened_at, artist, track)")
      .replaceAll("ON CONFLICT (lower(artist), lower(track))", "ON CONFLICT (artist, track)")
  )
}

export function fakeDatabase(db: DatabaseSync): SqliteD1 {
  const sources = new WeakMap<SqliteStatement, { sql: string; params: SQLInputValue[] }>()
  const statement = (sql: string, params: SQLInputValue[] = []): SqliteStatement => {
    const s: SqliteStatement = {
      bind: (...values) => statement(sql, values.map(sqlValue)),
      first: async () => db.prepare(sql).get(...params) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...params) }),
      run: async () => db.prepare(sql).run(...params),
    }
    sources.set(s, { sql, params })
    return s
  }
  const result = (s: SqliteStatement): BatchResult => {
    const source = sources.get(s)
    if (source === undefined) throw new Error("a statement of another database in the batch")
    const { sql, params } = source
    const prepared = db.prepare(sql)
    if (prepared.columns().length > 0) return { results: prepared.all(...params), meta: { rows_written: 0 } }
    return { results: [], meta: { rows_written: Number(prepared.run(...params).changes) } }
  }
  return {
    prepare: (sql) => statement(sqliteSql(sql)),
    batch: async (statements) => {
      db.exec("BEGIN")
      try {
        const results = statements.map(result)
        db.exec("COMMIT")
        return results
      } catch (error) {
        db.exec("ROLLBACK")
        throw error
      }
    },
  }
}

/** A call `fakeFetch` was made: its address, its JSON body (a GraphQL query and its variables, for the APIs that take one) and its headers. */
export interface Call {
  url: string
  body?: { query: string; variables: Record<string, unknown> }
  headers: Record<string, string>
}

/** The headers of a call as written (a plain object keeps its names' case, as the tests read them). */
function headersOf(headers: HeadersInit | undefined): Record<string, string> {
  if (headers === undefined) return {}
  if (headers instanceof Headers || Array.isArray(headers)) return Object.fromEntries(new Headers(headers))
  return { ...headers }
}

/** A fetch whose answer is the first route whose test matches the call (a `Response`, or anything else as JSON); a call no route matches fails the test. */
export function fakeFetch(routes: [(call: Call) => boolean, (call: Call) => unknown][]): { fetch: Fetch; calls: Call[] } {
  const calls: Call[] = []
  const fetch: Fetch = async (input, init) => {
    const call: Call = {
      url: input,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      headers: headersOf(init?.headers),
    }
    calls.push(call)
    const route = routes.find(([test]) => test(call))
    if (route === undefined) throw new Error(`no route for ${input} ${init?.body ?? ""}`)
    const answer = await route[1](call)
    return answer instanceof Response ? answer : Response.json(answer)
  }
  return { fetch, calls }
}

/** Deprecated: the D1 name, kept while `packages/web` hands the stand-in on to the apps; new code says `fakeDatabase`. */
export const sqliteD1 = fakeDatabase
