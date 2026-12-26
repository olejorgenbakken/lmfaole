import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

import { convertDump, literal, SCHEMA_NAMES, SCHEMAS } from "./import-d1-postgres.ts"

const DUMP = `
PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;
CREATE TABLE watches (id INTEGER PRIMARY KEY, watched_at INTEGER NOT NULL, action TEXT NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL,
  year INTEGER, show TEXT, season INTEGER, episode INTEGER, trakt_id INTEGER, show_trakt_id INTEGER, tmdb_id INTEGER, imdb_id TEXT, raw TEXT NOT NULL);
INSERT INTO watches VALUES (1, 1762000000, 'watch', 'movie', 'L''été', 2026, NULL, NULL, NULL, 10, NULL, 949, NULL, '{"movie":{"ids":{"slug":"heat-1995"}}}');
CREATE TABLE letterboxd (id TEXT PRIMARY KEY, kind TEXT NOT NULL, watched_on TEXT NOT NULL, title TEXT NOT NULL, year INTEGER, rating REAL,
  rewatch INTEGER NOT NULL, liked INTEGER NOT NULL, tmdb_id INTEGER, review TEXT, link TEXT NOT NULL, poster TEXT, published_at INTEGER NOT NULL, raw TEXT NOT NULL) WITHOUT ROWID;
INSERT INTO letterboxd VALUES ('x1', 'review', '2026-11-05', 'Heat', 1995, 4.5, 1, 0, 949, NULL, 'https://letterboxd.com/x/film/heat/', NULL, 1762000000, '<item/>');
CREATE TABLE something_else (id INTEGER);
INSERT INTO something_else VALUES (1);
COMMIT;
`

describe("a D1 dump as Postgres inserts", () => {
  it("inserts the schema's tables schema-qualified, quotes escaped, flags boolean, on conflict do nothing", () => {
    const converted = convertDump("watching", DUMP)
    assert.deepEqual(converted.counts, { watches: 1, letterboxd: 1 })
    assert.deepEqual(converted.unknown, ["something_else"])
    assert.ok(converted.missing.includes("ratings"))
    assert.ok(converted.sql.includes("insert into watching.watches (id, watched_at, action, type, title"))
    assert.ok(converted.sql.includes("'L''été'"))
    assert.ok(converted.sql.includes("'2026-11-05', 'Heat', 1995, 4.5, true, false, 949"))
    assert.ok(converted.sql.includes("on conflict do nothing;"))
    assert.ok(!converted.sql.includes("something_else ("))
    assert.ok(converted.sql.startsWith("-- watching: 2 rows"))
    assert.ok(converted.sql.includes("begin;") && converted.sql.trimEnd().endsWith("commit;"))
  })

  it("--replace truncates each imported table first, and only those", () => {
    const converted = convertDump("watching", DUMP, { replace: true })
    assert.ok(converted.sql.includes("truncate watching.watches;"))
    assert.ok(converted.sql.includes("truncate watching.letterboxd;"))
    assert.ok(!converted.sql.includes("truncate watching.ratings;"))
  })

  it("a literal is what Postgres reads back as the same value", () => {
    assert.equal(literal(null), "null")
    assert.equal(literal(42), "42")
    assert.equal(literal(4.5), "4.5")
    assert.equal(literal("a'b"), "'a''b'")
    assert.equal(literal(1, true), "true")
    assert.equal(literal(0, true), "false")
    assert.equal(literal(null, true), "null")
  })
})

describe("the specs and the migrations say the same tables and columns", () => {
  for (const schema of SCHEMA_NAMES) {
    it(`${schema}: every spec table is created by migrations-pg with exactly its columns`, () => {
      const dir = join(import.meta.dirname, "..", "packages", "db", schema, "migrations-pg")
      const sql = readdirSync(dir)
        .filter((name) => name.endsWith(".sql"))
        .toSorted()
        .map((name) => readFileSync(join(dir, name), "utf8"))
        .join("\n")
      for (const [table, spec] of Object.entries(SCHEMAS[schema])) {
        const created = new RegExp(`create table if not exists ${schema}\\.${table} \\(([\\s\\S]*?)\\n\\);`, "u").exec(sql)
        assert.ok(created !== null, `${schema}.${table} is created`)
        const columns = (created[1] ?? "")
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line !== "" && !line.startsWith("--") && !line.startsWith("primary key"))
          .map((line) => line.split(/\s+/u)[0]?.replace(/,$/u, ""))
        assert.deepEqual(columns, [...spec.columns], `${schema}.${table} columns`)
        assert.ok(sql.includes(`alter table ${schema}.${table} enable row level security;`), `${schema}.${table} has RLS deny-all`)
      }
    })
  }
})
