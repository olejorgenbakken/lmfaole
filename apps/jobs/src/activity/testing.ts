/** A fake database for the tests: SQLite in memory, made from the schema's D1 migrations in `migrations/` beside this file. Those files
 *  are the record of the tables as D1 had them and what the Postgres schemas are converted from; nothing applies them any more. The
 *  fake translates the jobs' Postgres spelling (`@lmfaole/worker/testing`), so the tests run the SQL the job sends. */

import type { Database } from "@lmfaole/worker/db"
import { fakeDatabase, migratedSqlite } from "@lmfaole/worker/testing"
import type { DatabaseSync } from "node:sqlite"

export function database(name: "music" | "gameplay" | "watching"): { db: Database; sqlite: DatabaseSync } {
  const sqlite = migratedSqlite(new URL(`./migrations/${name}/`, import.meta.url))
  return { sqlite, db: fakeDatabase(sqlite) }
}
