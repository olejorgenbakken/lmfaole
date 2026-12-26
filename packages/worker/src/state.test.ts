import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"

import { stateStore } from "./state.ts"
import { fakeDatabase } from "./testing.ts"

test("state is kept by key, and a put replaces it", async () => {
  const sqlite = new DatabaseSync(":memory:")
  sqlite.exec("CREATE TABLE state (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
  const store = stateStore(fakeDatabase(sqlite))
  assert.equal(await store.get("cursor"), null)
  await store.put("cursor", "2026-12-26T05:00:00Z")
  await store.put("cursor", "2027-01-02T05:00:00Z")
  assert.equal(await store.get("cursor"), "2027-01-02T05:00:00Z")
})
