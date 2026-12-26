/** Imports the D1 database `site` into the `site` schema in Supabase Postgres, once at cutover (and again safely: every write is an
 *  upsert on the table's primary key, so a second run changes nothing it already wrote).
 *
 *  The dump is what D1 gives: a SQL export (`npx wrangler d1 export site --remote --output=site.sql`, with the owner's Cloudflare
 *  credentials) or a SQLite file of the same database. Only the tables and columns of
 *  `packages/db/site/migrations-pg/20261226120000_site_schema.sql` are read; anything else in the dump (`_cf_KV`, `d1_migrations`, a
 *  column added later) is named in the output and left behind, never guessed at. Apply that migration first.
 *
 *  The connection is `SUPABASE_DB_URL` from the environment (never an argument, never printed): the Supabase pooler or direct URL,
 *  with `?sslmode=require`. It connects with `pg`, which `@lmfaole/web` carries for the apps; where it is not installed the script
 *  says so and stops, rather than carrying a driver of its own. `--dry-run` reads the dump and counts, and connects to nothing.
 *
 *  node scripts/import-site.ts <dump.sql|dump.sqlite> [--dry-run] */

import { readFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

import { print } from "./print.ts"

export type Value = string | number | null
export interface DumpRow {
  table: string
  columns: readonly string[]
  values: readonly Value[]
}

/** The `site` tables, their columns in the migration's order, and each one's primary key: the allowlist the dump is read against. */
export const TABLES: Readonly<Record<string, { columns: readonly string[]; key: readonly string[] }>> = {
  cv_person: { columns: ["id", "navn", "tittel", "arbeidsgiver", "sted"], key: ["id"] },
  cv_employer: { columns: ["id", "navn", "sted"], key: ["id"] },
  cv_position: { columns: ["id", "arbeidsgiver_id", "fra", "til", "aar", "tittel", "beskrivelse", "kortbeskrivelse"], key: ["id"] },
  cv_education: { columns: ["id", "fra", "til", "aar", "grad", "institusjon", "beskrivelse", "kortbeskrivelse"], key: ["id"] },
  cv_project: { columns: ["id", "stilling_id", "fra", "til", "aar", "navn", "tittel", "url", "beskrivelse", "kortbeskrivelse", "repo"], key: ["id"] },
  cv_link: { columns: ["id", "navn", "url"], key: ["id"] },
  glossary_term: { columns: ["id", "term", "url"], key: ["id"] },
  og_page: { columns: ["id", "title", "description", "heading", "lead", "image"], key: ["id"] },
  github_repos: { columns: ["full_name", "description", "language", "stars", "fork", "archived", "created_at", "pushed_at"], key: ["full_name"] },
  github_items: { columns: ["id", "kind", "repo", "number", "title", "state", "merged", "created_at", "closed_at"], key: ["id"] },
  github_days: { columns: ["day", "contributions"], key: ["day"] },
  github_project_commits: { columns: ["repo", "sha", "message", "committed_at"], key: ["repo"] },
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)

// ---------------------------------------------------------------------------------------------------------------- a SQL dump

/** A string literal at `at` (the opening quote), where `''` is a quote. */
function stringLiteral(sql: string, at: number): { value: string; next: number } {
  let value = ""
  let i = at + 1
  while (i < sql.length) {
    if (sql[i] === "'" && sql[i + 1] === "'") {
      value += "'"
      i += 2
    } else if (sql[i] === "'") return { value, next: i + 1 }
    else value += sql[i++]
  }
  throw new Error("the dump ends inside a string literal")
}

/** One literal of a `VALUES` tuple at `at`: a string, a number, `NULL`, `TRUE`/`FALSE` (1/0, as D1 kept them). */
function literal(sql: string, at: number): { value: Value; next: number } {
  const rest = sql.slice(at)
  const word = /^(NULL|TRUE|FALSE)\b/iu.exec(rest)
  if (word !== null) {
    const values: Record<string, Value> = { NULL: null, TRUE: 1, FALSE: 0 }
    return { value: values[word[1]?.toUpperCase() ?? ""] ?? null, next: at + word[0].length }
  }
  const number = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/u.exec(rest)
  if (number !== null) return { value: Number(number[0]), next: at + number[0].length }
  if (rest.startsWith("'")) return stringLiteral(sql, at)
  throw new Error(`the dump has a value this import does not read, at: ${rest.slice(0, 40)}`)
}

const skip = (sql: string, at: number, pattern: RegExp): number => {
  let i = at
  while (i < sql.length && pattern.test(sql[i] ?? "")) i++
  return i
}

/** One `(…)` tuple at `at`. */
function tuple(sql: string, at: number): { row: Value[]; next: number } {
  const row: Value[] = []
  let i = at + 1
  for (;;) {
    const { value, next } = literal(sql, skip(sql, i, /\s/u))
    row.push(value)
    i = skip(sql, next, /\s/u)
    if (sql[i] === ",") i++
    else if (sql[i] === ")") return { row, next: i + 1 }
    else throw new Error(`the dump's tuple does not end, at: ${sql.slice(i, i + 40)}`)
  }
}

/** The tuples of one `VALUES …;`, from just after the word. */
function tuples(sql: string, at: number): { rows: Value[][]; next: number } {
  const rows: Value[][] = []
  let i = at
  for (;;) {
    i = skip(sql, i, /[\s,]/u)
    if (sql[i] === ";" || i >= sql.length) return { rows, next: i + 1 }
    if (sql[i] !== "(") throw new Error(`the dump's VALUES is not tuples, at: ${sql.slice(i, i + 40)}`)
    const { row, next } = tuple(sql, i)
    rows.push(row)
    i = next
  }
}

export interface Dump {
  rows: DumpRow[]
  /** Tables and columns in the dump that the schema does not have, left behind. */
  skipped: string[]
}

/** The rows of one `INSERT`, and what of it the schema does not have. */
function insertRows(table: string, named: string[] | undefined, values: readonly (readonly Value[])[]): Dump {
  const spec = TABLES[table]
  if (spec === undefined) return { rows: [], skipped: [table] }
  const columns = named ?? spec.columns
  const skipped = columns.filter((column) => !spec.columns.includes(column)).map((column) => `${table}.${column}`)
  const kept = columns.map((column, index) => ({ column, index })).filter(({ column }) => spec.columns.includes(column))
  const rows = values.map((row) => {
    if (row.length !== columns.length) throw new Error(`a ${table} row has ${row.length} values for ${columns.length} columns`)
    return { table, columns: kept.map(({ column }) => column), values: kept.map(({ index }) => row[index] ?? null) }
  })
  return { rows, skipped }
}

/** The rows of a D1 SQL export, for the `site` tables only. An `INSERT` without a column list is read in the migration's column order. */
export function parseSqlDump(sql: string): Dump {
  const rows: DumpRow[] = []
  const skipped = new Set<string>()
  const insert = /INSERT\s+(?:OR\s+\w+\s+)?INTO\s+"?([A-Za-z_][A-Za-z0-9_]*)"?(?:\s*\(([^)]*)\))?\s+VALUES\s*/giu
  for (let match = insert.exec(sql); match !== null; match = insert.exec(sql)) {
    const { rows: values, next } = tuples(sql, insert.lastIndex)
    insert.lastIndex = next
    const named = match[2]?.split(",").map((column) => column.trim().replaceAll('"', ""))
    const dump = insertRows(match[1] ?? "", named, values)
    rows.push(...dump.rows)
    for (const name of dump.skipped) skipped.add(name)
  }
  return { rows, skipped: [...skipped].toSorted() }
}

// ---------------------------------------------------------------------------------------------------------------- a SQLite file

/** One cell of a SQLite row as a value to write: a bigint beyond a double's exact integers goes as text, which Postgres reads into the bigint column as it was. */
const cell = (value: unknown): Value => {
  if (typeof value === "bigint") return Number.isSafeInteger(Number(value)) ? Number(value) : value.toString()
  return typeof value === "string" || typeof value === "number" ? value : null
}

/** The rows of one table of a SQLite file, for the columns of the schema it has. */
function sqliteRows(db: DatabaseSync, table: string, spec: { columns: readonly string[] }): DumpRow[] {
  const present = new Set(
    db
      .prepare(`PRAGMA table_info("${table}")`)
      .all()
      .flatMap((row) => (isRecord(row) && typeof row["name"] === "string" ? [row["name"]] : [])),
  )
  const columns = spec.columns.filter((column) => present.has(column))
  return db
    .prepare(`SELECT ${columns.map((column) => `"${column}"`).join(", ")} FROM "${table}"`)
    .all()
    .flatMap((row) => (isRecord(row) ? [{ table, columns, values: columns.map((column) => cell(row[column])) }] : []))
}

/** The rows of a SQLite file of the D1 database, for the `site` tables it has. */
export function readSqliteDump(path: string): Dump {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    const present = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .flatMap((row) => (isRecord(row) && typeof row["name"] === "string" ? [row["name"]] : [])),
    )
    const rows = Object.entries(TABLES).flatMap(([table, spec]) => (present.has(table) ? sqliteRows(db, table, spec) : []))
    const skipped = [...present].filter((table) => TABLES[table] === undefined && !table.startsWith("sqlite_")).toSorted()
    return { rows, skipped }
  } finally {
    db.close()
  }
}

/** A dump file, whichever of the two D1 gives: a SQLite file by its header, a SQL export otherwise. */
export function readDump(path: string): Dump {
  const head = readFileSync(path).subarray(0, 16).toString("utf8")
  return head.startsWith("SQLite format 3") ? readSqliteDump(path) : parseSqlDump(readFileSync(path, "utf8"))
}

// ---------------------------------------------------------------------------------------------------------------- into Postgres

/** One upsert for `count` rows of `table`: on the primary key, every other column takes the dump's value, so a re-run is a no-op. */
export function upsertSql(table: string, columns: readonly string[], count: number): string {
  const spec = TABLES[table]
  if (spec === undefined) throw new Error(`no site table ${table}`)
  const tuplesSql = Array.from({ length: count }, (_, row) => `(${columns.map((_column, column) => `$${row * columns.length + column + 1}`).join(", ")})`).join(
    ", ",
  )
  const updates = columns.filter((column) => !spec.key.includes(column)).map((column) => `${column} = EXCLUDED.${column}`)
  const conflict = updates.length === 0 ? "DO NOTHING" : `DO UPDATE SET ${updates.join(", ")}`
  return `INSERT INTO site.${table} (${columns.join(", ")}) VALUES ${tuplesSql} ON CONFLICT (${spec.key.join(", ")}) ${conflict}`
}

interface PgClient {
  connect(): Promise<void>
  query(text: string, params?: readonly Value[]): Promise<unknown>
  end(): Promise<void>
}

type AnyFunction = (...args: never[]) => unknown
const isFunction = (value: unknown): value is AnyFunction => typeof value === "function"

/** The `pg` driver, which `@lmfaole/web` carries; named here rather than depended on twice. */
async function connect(url: string): Promise<PgClient> {
  let loaded: unknown
  try {
    // A variable specifier, so this typechecks before the foundation branch installs `pg` with `@lmfaole/web`.
    const specifier: string = "pg"
    loaded = await import(specifier)
  } catch {
    throw new Error("the `pg` driver is not installed (it comes with @lmfaole/web); run `npm install` at the root first")
  }
  const Client = isRecord(loaded) ? (loaded["Client"] ?? (isRecord(loaded["default"]) ? loaded["default"]["Client"] : undefined)) : undefined
  if (!isFunction(Client)) throw new TypeError("the installed `pg` has no Client")
  const client: unknown = Reflect.construct(Client, [{ connectionString: url }])
  if (!isRecord(client) || !isFunction(client["connect"]) || !isFunction(client["query"]) || !isFunction(client["end"]))
    throw new TypeError("the installed `pg` Client is not the shape this import uses")
  const call = (name: string, args: readonly unknown[]): Promise<unknown> => {
    const method = client[name]
    return isFunction(method) ? Promise.resolve(Reflect.apply(method, client, args)) : Promise.reject(new TypeError(`pg Client has no ${name}`))
  }
  return {
    connect: async () => {
      await call("connect", [])
    },
    query: (text, params) => call("query", params === undefined ? [text] : [text, params]),
    end: async () => {
      await call("end", [])
    },
  }
}

const BATCH = 500

/** One table's rows, upserted in batches. */
async function importTable(client: PgClient, table: string, rows: readonly DumpRow[]): Promise<void> {
  for (let at = 0; at < rows.length; at += BATCH) {
    const batch = rows.slice(at, at + BATCH)
    const columns = batch[0]?.columns ?? []
    if (batch.some((row) => row.columns.join(",") !== columns.join(","))) throw new Error(`${table} rows do not share one column list`)
    await client.query(
      upsertSql(table, columns, batch.length),
      batch.flatMap((row) => row.values),
    )
  }
}

/** Every row upserted in one transaction, so a dump that fails halfway leaves the schema as it was. Counts by table. */
export async function importRows(client: PgClient, rows: readonly DumpRow[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  await client.query("BEGIN")
  try {
    for (const table of Object.keys(TABLES)) {
      const own = rows.filter((row) => row.table === table)
      await importTable(client, table, own)
      if (own.length > 0) counts.set(table, own.length)
    }
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {})
    throw error
  }
  return counts
}

/** What the dump holds, by table, and what was left behind. */
function report({ rows, skipped }: Dump): void {
  const counts = new Map<string, number>()
  for (const row of rows) counts.set(row.table, (counts.get(row.table) ?? 0) + 1)
  for (const [table, count] of counts) print(`${table}: ${count}`)
  if (skipped.length > 0) print(`left behind (not in the site schema): ${skipped.join(", ")}`)
}

async function write(rows: readonly DumpRow[]): Promise<void> {
  const url = process.env["SUPABASE_DB_URL"] ?? ""
  if (url === "") throw new Error("SUPABASE_DB_URL is not set (the Supabase connection string, with ?sslmode=require); nothing was written")
  const client = await connect(url)
  try {
    await client.connect()
    await importRows(client, rows)
  } finally {
    await client.end().catch(() => {})
  }
  print(`imported ${rows.length} rows into the site schema`)
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({ options: { "dry-run": { type: "boolean", default: false } }, allowPositionals: true })
  const [path] = positionals
  if (path === undefined || positionals.length > 1) throw new Error("usage: node scripts/import-site.ts <dump.sql|dump.sqlite> [--dry-run]")
  const dump = readDump(path)
  report(dump)
  if (values["dry-run"]) print("dry run: nothing was written")
  else await write(dump.rows)
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main()
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}
