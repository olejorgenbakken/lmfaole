/** Turns a D1 export into Postgres inserts for Supabase, once per database at cutover: the schemas are
 * `packages/db/{music,watching,gameplay}/migrations-pg`, and this is the data half of the move (the app half is apps/medier).
 *
 *   npx wrangler d1 export music --remote --output music.sql        # likewise watching, gameplay
 *   node scripts/import-d1-postgres.ts music music.sql --out music-pg.sql
 *   # then run music-pg.sql against Supabase (SQL editor, or psql "$SUPABASE_DB_URL" -f music-pg.sql)
 *
 * The dump is read by loading it into an in-memory SQLite (`node:sqlite`) and selecting the tables the schema knows, column by column —
 * a table or column the dump has that the schema does not is left out and named, never guessed at. Values are converted to the Postgres
 * types the migrations declare (0/1 flags to boolean; days stay `YYYY-MM-DD` text, which a `date` column takes as it is).
 *
 * Idempotent: every insert is `on conflict do nothing`, so running the same file twice adds nothing — and, by the same token, a row that
 * changed in D1 after a first import is not updated by a second. Freeze the writer, import, check the counts the header prints against
 * D1, then move the route. `--replace` instead truncates each imported table first (a clean re-import; destructive, so it is asked for
 * by name). `--dry-run` prints the counts and writes nothing.
 *
 * Generic over the three schemas in `SCHEMAS`: a fourth (site, say) is a spec entry here and its migrations-pg beside the others,
 * nothing else. No credentials are read: the script writes SQL, whoever runs it holds the keys. */

import { readFileSync, writeFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import { parseArgs } from "node:util"

/** A table of a schema: its columns in migration order, and which of them were 0/1 flags in D1 and are boolean in Postgres. */
export interface TableSpec {
  readonly columns: readonly string[]
  readonly booleans?: readonly string[]
}

export type SchemaName = "music" | "watching" | "gameplay"

export const SCHEMA_NAMES: readonly SchemaName[] = ["music", "watching", "gameplay"]

/** The tables each schema imports, in an order that reads well in the output. Views (`gameplay.sessions`) are made by the migration. */
export const SCHEMAS: Record<SchemaName, Record<string, TableSpec>> = {
  music: {
    listens: {
      columns: [
        "listened_at",
        "artist",
        "track",
        "album",
        "duration_ms",
        "spotify_id",
        "recording_mbid",
        "release_mbid",
        "artist_mbids",
        "client",
        "recording_msid",
        "inserted_at",
      ],
    },
    undated_listens: { columns: ["source", "position", "artist", "track", "album", "mbid"] },
    loves: { columns: ["artist", "track", "loved_at", "track_mbid", "artist_mbid", "url"] },
    spotify_saved: { columns: ["spotify_id", "saved_at", "artist", "track", "album"] },
    spotify_saved_albums: { columns: ["spotify_id", "saved_at", "artist", "album"] },
    spotify_followed: { columns: ["spotify_id", "artist"] },
    apple_favorites: { columns: ["kind", "item_ref", "preference", "description", "modified_at"] },
    collection: { columns: ["artist", "title", "format", "kind", "status", "year", "added_on", "discogs_release_id"] },
    concerts: { columns: ["on_date", "title", "venue", "at_time"] },
    concert_acts: { columns: ["on_date", "title", "artist", "billing", "setlist_url"] },
    venues: { columns: ["venue", "lat", "lon"] },
    state: { columns: ["key", "value"] },
  },
  watching: {
    watches: {
      columns: ["id", "watched_at", "action", "type", "title", "year", "show", "season", "episode", "trakt_id", "show_trakt_id", "tmdb_id", "imdb_id", "raw"],
    },
    ratings: { columns: ["type", "trakt_id", "rating", "rated_at", "title", "year", "raw"] },
    letterboxd: {
      columns: ["id", "kind", "watched_on", "title", "year", "rating", "rewatch", "liked", "tmdb_id", "review", "link", "poster", "published_at", "raw"],
      booleans: ["rewatch", "liked"],
    },
    film_log: { columns: ["id", "watched_on", "title", "year", "tmdb_id", "cinema", "seat", "note", "same_as"] },
    tv_log: { columns: ["id", "watched_on", "show", "tmdb_id", "season", "episode", "episode_title"] },
    cinemas: { columns: ["name", "city", "country", "website"] },
    apple_tv: { columns: ["started_at", "show", "season", "episode", "episode_title", "watched_ms"] },
    state: { columns: ["key", "value"] },
  },
  gameplay: {
    games: {
      columns: [
        "source",
        "game_id",
        "name",
        "platform",
        "minutes",
        "last_played",
        "achievements_total",
        "achievements_earned",
        "achievements_checked",
        "updated_at",
      ],
    },
    play_events: { columns: ["source", "game_id", "at", "minutes_total", "minutes_added", "baseline", "presence"], booleans: ["baseline"] },
    achievements: { columns: ["source", "achievement_id", "game_id", "title", "description", "points", "hardcore", "unlocked_at"], booleans: ["hardcore"] },
    game_log: { columns: ["id", "on_date", "title", "status", "hours", "platform", "source", "igdb_id", "note"] },
    game_collection: { columns: ["id", "title", "year", "status", "platform", "added_on", "source", "igdb_id"] },
    profile: { columns: ["source", "key", "day", "value"] },
    state: { columns: ["key", "value"] },
  },
}

export type Value = string | number | bigint | null | Uint8Array

/** A value as a Postgres literal. Text is single-quoted with quotes doubled (standard-conforming strings); a NUL cannot be stored, so it goes. */
const isTrue = (value: Value): boolean => value === 1 || value === 1n || value === "1"

export function literal(value: Value, boolean = false): string {
  if (value === null) return "null"
  if (boolean) return isTrue(value) ? "true" : "false"
  if (typeof value === "number" && !Number.isFinite(value)) throw new TypeError(`not a finite number: ${value}`)
  if (typeof value === "number" || typeof value === "bigint") return String(value)
  if (value instanceof Uint8Array) return `'\\x${Buffer.from(value).toString("hex")}'::bytea`
  return `'${value.replaceAll("\0", "").replaceAll("'", "''")}'`
}

/** A cell out of SQLite, as a value this script can write; anything else is a dump it does not understand, said out loud. */
function cellOf(value: unknown): Value {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "bigint" || value instanceof Uint8Array) return value
  throw new TypeError(`a dump cell of a kind not expected: ${typeof value}`)
}

/** Rows per insert: big enough that a hundred thousand listens are a few hundred statements, small enough to paste into the SQL editor. */
export const BATCH = 500

/** The inserts of one table, batched, each `on conflict do nothing` so the file can be run again. */
export function insertStatements({
  schema,
  table,
  spec,
  rows,
}: {
  schema: SchemaName
  table: string
  spec: TableSpec
  rows: readonly (readonly Value[])[]
}): string[] {
  const booleans = new Set(spec.booleans ?? [])
  const head = `insert into ${schema}.${table} (${spec.columns.join(", ")}) values`
  const statements: string[] = []
  for (let from = 0; from < rows.length; from += BATCH) {
    const values = rows
      .slice(from, from + BATCH)
      .map((row) => `  (${row.map((value, index) => literal(value, booleans.has(spec.columns[index] ?? ""))).join(", ")})`)
      .join(",\n")
    statements.push(`${head}\n${values}\non conflict do nothing;`)
  }
  return statements
}

export interface Converted {
  sql: string
  /** Rows per table, the tables the dump had; a schema table the dump lacks is absent here and named in `missing`. */
  counts: Record<string, number>
  missing: string[]
  /** Tables in the dump the schema does not know (left out). */
  unknown: string[]
}

/** The tables a dump holds, its own bookkeeping left out. */
function presentTables(db: DatabaseSync): Set<string> {
  return new Set(
    db
      .prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '_cf_%'")
      .all()
      .map((row) => String(row["name"])),
  )
}

/** One table's rows out of the dump, its spec's columns in order. */
function rowsOf(db: DatabaseSync, table: string, spec: TableSpec): Value[][] {
  return db
    .prepare(`select ${spec.columns.map((column) => `"${column}"`).join(", ")} from "${table}"`)
    .all()
    .map((row) => spec.columns.map((column) => cellOf(row[column])))
}

function headerOf(schema: SchemaName, converted: Omit<Converted, "sql">, replace: boolean): string[] {
  const total = Object.values(converted.counts).reduce((sum, count) => sum + count, 0)
  const counts = Object.entries(converted.counts)
    .map(([table, count]) => `${table} ${count}`)
    .join(", ")
  return [
    `-- ${schema}: ${total} rows from a D1 export, by scripts/import-d1-postgres.ts. Run after packages/db/${schema}/migrations-pg/*.sql.`,
    `-- Counts: ${counts || "none"}.`,
    ...(converted.missing.length > 0 ? [`-- Not in the dump (left empty): ${converted.missing.join(", ")}.`] : []),
    ...(converted.unknown.length > 0 ? [`-- In the dump but not in the schema (left out): ${converted.unknown.join(", ")}.`] : []),
    replace ? "-- --replace: each table is truncated before its inserts." : "-- Idempotent: on conflict do nothing; a changed row is not updated by a re-run.",
  ]
}

/** Every table of the schema the dump has: its counts, its inserts (truncates first where asked), and the tables it lacks. */
function collect(
  db: DatabaseSync,
  schema: SchemaName,
  { present, replace }: { present: ReadonlySet<string>; replace: boolean },
): { counts: Record<string, number>; missing: string[]; parts: string[] } {
  const counts: Record<string, number> = {}
  const missing: string[] = []
  const parts: string[] = []
  for (const [table, spec] of Object.entries(SCHEMAS[schema])) {
    if (!present.has(table)) {
      missing.push(table)
      continue
    }
    const rows = rowsOf(db, table, spec)
    counts[table] = rows.length
    if (replace) parts.push(`truncate ${schema}.${table};`)
    parts.push(...insertStatements({ schema, table, spec, rows }))
  }
  return { counts, missing, parts }
}

/** A D1 dump (SQLite SQL, as `wrangler d1 export` writes it) as Postgres inserts for `schema`. */
export function convertDump(schema: SchemaName, dump: string, { replace = false }: { replace?: boolean } = {}): Converted {
  const db = new DatabaseSync(":memory:")
  try {
    db.exec(dump)
    const present = presentTables(db)
    const { counts, missing, parts } = collect(db, schema, { present, replace })
    const unknown = [...present].filter((table) => !(table in SCHEMAS[schema])).toSorted()
    const header = headerOf(schema, { counts, missing, unknown }, replace)
    return { sql: `${header.join("\n")}\n\nbegin;\n${parts.join("\n\n")}\ncommit;\n`, counts, missing, unknown }
  } finally {
    db.close()
  }
}

const isSchema = (name: string): name is SchemaName => SCHEMA_NAMES.some((one) => one === name)

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: "string" }, replace: { type: "boolean", default: false }, "dry-run": { type: "boolean", default: false } },
  })
  const [schema, dumpFile] = positionals
  if (schema === undefined || dumpFile === undefined || !isSchema(schema)) {
    console.error("usage: node scripts/import-d1-postgres.ts <music|watching|gameplay> <d1-export.sql> [--out <file>] [--replace] [--dry-run]")
    process.exit(2)
  }
  // Progress goes to stderr, so the SQL on stdout can be piped straight to psql.
  const converted = convertDump(schema, readFileSync(dumpFile, "utf8"), { replace: values.replace })
  for (const [table, count] of Object.entries(converted.counts)) console.error(`${schema}.${table}: ${count} rows`)
  if (converted.missing.length > 0) console.error(`not in the dump: ${converted.missing.join(", ")}`)
  if (converted.unknown.length > 0) console.error(`left out (not in the schema): ${converted.unknown.join(", ")}`)
  if (values["dry-run"]) console.error("dry run: nothing written")
  else if (values.out !== undefined) {
    writeFileSync(values.out, converted.sql)
    console.error(`wrote ${values.out}`)
  } else process.stdout.write(converted.sql)
}
