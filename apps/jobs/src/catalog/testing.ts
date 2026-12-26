/** Stand-ins for the tests: the database as SQLite in memory, made from packages/db's migrations (the `site` tables as D1 had them, what the Postgres schema is converted from), the API answers in fixtures/, and fetch answering from a table of addresses. */

import type { Database } from "@lmfaole/worker/db"
import { at, type Fields, isFields, list } from "@lmfaole/worker/json"
import { migratedSqlite, fakeDatabase } from "@lmfaole/worker/testing"
import { readFileSync } from "node:fs"
import type { DatabaseSync } from "node:sqlite"

export { type Call, fakeFetch } from "@lmfaole/worker/testing"

export function database(name: "site"): { db: Database; sqlite: DatabaseSync } {
  const sqlite = migratedSqlite(new URL(`../../../../packages/db/${name}/migrations/`, import.meta.url))
  return { sqlite, db: fakeDatabase(sqlite) }
}

export const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"))

/** The objects of a list in a fixture: the fixture itself, or what is at `path` in it. */
export const fixtureObjects = (name: string, ...path: readonly string[]): Fields[] => list(at(fixture(name), ...path)).filter(isFields)
