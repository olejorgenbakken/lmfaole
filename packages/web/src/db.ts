/**
 * Reading (and, for the jobs, writing) Supabase Postgres. One schema per former D1 database (`site`, `music`, …), reached through the
 * Supabase pooler with `SUPABASE_DB_URL` (see `.env.example` at the root; the value is a secret and lives in Vercel's environment, never
 * in the repository). The shape is the one the apps already read D1 through — `prepare(sql).bind(…).all()`, `batch`, `readAll`, `readOr` —
 * so a `stored.ts` changes its import, not its queries: `?` placeholders are numbered (`$1`, `$2`, …) here, and unqualified table names
 * resolve in the schema because every connection a statement runs on has its `search_path` set to it first.
 */

import postgres from 'postgres'

import { field } from './json.ts'

export type Row = Record<string, unknown>
export type Param = string | number | boolean | null

/** What a statement answers: its rows, and how many rows it touched (a write's count, a read's rows; a test's stand-in may not say). */
export interface Answer {
  results: Row[]
  count?: number
}

/** As much of D1's binding as is used, over Postgres: statements, with their parameters bound, asked alone or together. */
export interface Statement {
  bind(...values: Param[]): Statement
  all(): Promise<Answer>
  run(): Promise<Answer>
  first(): Promise<Row | null>
}
export interface Database {
  prepare(sql: string): Statement
  batch(statements: Statement[]): Promise<Answer[]>
}

/** A setting of the environment (Vercel's, or `.env` locally), or nothing where it is not set or is empty. */
export function env(name: string): string | undefined {
  const value = process.env[name]?.trim()
  return value === undefined || value === '' ? undefined : value
}

/**
 * The error of a table that is not there: Postgres' `42P01` («relation "cv_person" does not exist»), and SQLite's, so a test's stand-in
 * and a not-yet-migrated read mean the same. The migration is not applied yet; that is no rows, not a failure.
 */
export function isMissingTable(error: unknown): boolean {
  if (field(error, 'code') === '42P01') return true
  return /relation .* does not exist|no such table/i.test(error instanceof Error ? error.message : String(error))
}

/**
 * `?` placeholders numbered for Postgres (`$1`, `$2`, …), in order. A `?` inside a string, a quoted name or a comment is the query's own
 * and is left alone; a query never writes `$n` itself, so the numbers cannot clash.
 */
export function numberedPlaceholders(sql: string): string {
  let out = ''
  let next = 1
  let i = 0
  while (i < sql.length) {
    const rest = sql.slice(i)
    const quoted = /^'(?:[^']|'')*'|^"(?:[^"]|"")*"|^--[^\n]*|^\/\*[\s\S]*?\*\//.exec(rest)?.[0]
    if (quoted !== undefined) {
      out += quoted
      i += quoted.length
    } else if (rest.startsWith('?')) {
      out += `$${next++}`
      i++
    } else {
      out += rest[0]
      i++
    }
  }
  return out
}

type Sql = ReturnType<typeof postgres>
type Reserved = Awaited<ReturnType<Sql['reserve']>>

/** One client for the process: a serverless function is reused while it is warm, and the pooler is what many functions share. */
let client: { url: string; sql: Sql } | null = null
const databases = new Map<string, Database>()

function pool(url: string): Sql {
  if (client?.url !== url) {
    // `prepare: false` because the Supabase pooler (transaction mode) cannot keep a prepared statement between transactions, and
    // `ssl: 'require'` because the connection carries the database password. Few connections: the pooler is the pool.
    client = { url, sql: postgres(url, { prepare: false, ssl: 'require', max: 5 }) }
  }
  return client.sql
}

/** A statement as it was prepared, so `batch` can run the very statements it was handed, in order, on one connection. */
interface Prepared {
  sql: string
  params: Param[]
}

async function runPrepared(reserved: Reserved, { sql, params }: Prepared): Promise<Answer> {
  const rows = await reserved.unsafe(numberedPlaceholders(sql), [...params])
  const results: Row[] = [...rows]
  const count = field(rows, 'count')
  return { results, count: typeof count === 'number' ? count : results.length }
}

/**
 * The database of one schema (`site`, `music`, …), or nothing where `SUPABASE_DB_URL` is not set — a page then shows its fallback, as it
 * did before there was a database. The same `Database` is handed back for a schema while the process lives. Every statement (and a whole
 * `batch`, sequentially) runs on one reserved connection whose `search_path` is the schema: the pooler may hand the next transaction a
 * different connection, so the path is set where the statement runs, never assumed from an earlier one.
 */
export function database(schema: string): Database | null {
  if (!/^[a-z_][a-z0-9_]*$/i.test(schema)) throw new TypeError(`not a schema name: ${schema}`)
  const url = env('SUPABASE_DB_URL')
  if (url === undefined) return null
  const known = databases.get(`${url}\n${schema}`)
  if (known !== undefined) return known

  const prepared = new WeakMap<Statement, Prepared>()
  const onConnection = async <T>(work: (reserved: Reserved) => Promise<T>): Promise<T> => {
    const reserved = await pool(url).reserve()
    try {
      await reserved.unsafe('select set_config($1, $2, false)', ['search_path', schema])
      return await work(reserved)
    } finally {
      reserved.release()
    }
  }
  const statement = (sql: string, params: Param[] = []): Statement => {
    const own: Statement = {
      bind: (...values) => statement(sql, values),
      all: () => onConnection((reserved) => runPrepared(reserved, { sql, params })),
      run: () => onConnection((reserved) => runPrepared(reserved, { sql, params })),
      first: async () => (await own.all()).results[0] ?? null,
    }
    prepared.set(own, { sql, params })
    return own
  }
  const db: Database = {
    prepare: (sql) => statement(sql),
    batch: (statements) =>
      onConnection(async (reserved) => {
        const answers: Answer[] = []
        for (const one of statements) {
          const own = prepared.get(one)
          if (own === undefined) throw new Error('a statement of another database in the batch')
          answers.push(await runPrepared(reserved, own))
        }
        return answers
      }),
  }
  databases.set(`${url}\n${schema}`, db)
  return db
}

/** A query: its SQL alone, or with the values of its `?`s. */
export type Query = string | { sql: string; params: readonly Param[] }

/** The rows of each query, in order, in one batch. */
export async function readAll(db: Database, queries: readonly Query[]): Promise<Row[][]> {
  const answers = await db.batch(queries.map((query) => (typeof query === 'string' ? db.prepare(query) : db.prepare(query.sql).bind(...query.params))))
  return answers.map((answer) => answer.results)
}

/** Where `readOr` reads from, and what it gives where it cannot. */
export interface ReadOptions<T> {
  /** The schema of the former D1 database (`site`, `music`, …). */
  schema: string
  /** What is read, for the log line. */
  what: string
  ask: (db: Database) => Promise<T>
  fallback: T
}

/**
 * What `ask` reads from `schema`, or `fallback` where Supabase is not configured or cannot answer, so a page looks as it did before
 * there was a database. A table that is not there yet is the same as no rows; anything else is worth seeing in the function's logs, as
 * «`what` could not be read from Supabase».
 */
export async function readOr<T>({ schema, what, ask, fallback }: ReadOptions<T>): Promise<T> {
  try {
    const db = database(schema)
    if (db === null) return fallback
    return await ask(db)
  } catch (error) {
    if (!isMissingTable(error)) console.error(`${what} could not be read from Supabase`, error)
    return fallback
  }
}

/** The rows of a table that may not be there yet (a migration not applied): none where it is not. Any other failure is thrown. */
export async function optional(rows: Promise<Row[]>): Promise<Row[]> {
  try {
    return await rows
  } catch (error) {
    if (isMissingTable(error)) return []
    throw error
  }
}

/**
 * A number, or null. Postgres hands a `bigint` (`count(*)`) and a `numeric` over as a string, so a string that is a number is one;
 * anything else is not.
 */
export const num = (value: unknown): number | null => {
  if (typeof value === 'bigint') return Number(value)
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}
export const str = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null)
