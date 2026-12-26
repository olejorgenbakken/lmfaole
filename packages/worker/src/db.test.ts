import assert from "node:assert/strict"
import { test } from "node:test"

import { database, numbered, rowsWritten } from "./db.ts"

test("placeholders are numbered, a ? in a string or a name is not one", () => {
  assert.equal(numbered("SELECT * FROM t WHERE a = ? AND b = 'why?' AND \"c?\" = ?"), "SELECT * FROM t WHERE a = $1 AND b = 'why?' AND \"c?\" = $2")
  assert.equal(numbered("SELECT 'it''s ?' , ?::text"), "SELECT 'it''s ?' , $1::text")
  assert.equal(numbered("SELECT 1"), "SELECT 1")
})

test("no database without a URL, and a schema is a plain name or an error", () => {
  const kept = process.env.SUPABASE_DB_URL
  delete process.env.SUPABASE_DB_URL
  try {
    assert.equal(database("music"), null)
  } finally {
    if (kept !== undefined) process.env.SUPABASE_DB_URL = kept
  }
  assert.equal(database("music", ""), null)
  assert.throws(() => database('music"; DROP TABLE listens; --', "postgres://example.invalid/db"), /not a schema name/u)
})

test("rowsWritten sums what a batch reported", () => {
  assert.equal(rowsWritten([{ meta: { rows_written: 2 } }, { meta: { rows_written: 3 } }, {}]), 5)
})

test("an answer without a count, or with one that is not a number, counts for nothing", () => {
  assert.equal(rowsWritten([null, undefined, {}, { meta: {} }, { meta: { rows_written: "4" } }, { meta: { rows_written: 1 } }]), 1)
})
