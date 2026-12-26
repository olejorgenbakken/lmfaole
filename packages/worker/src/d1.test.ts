// The deprecated name hands on db.ts itself, not a copy that could drift, while packages/web still imports it.
import assert from "node:assert/strict"
import { test } from "node:test"

import * as db from "./db.ts"
import * as d1 from "./d1.ts"

test("the D1 name is db.ts's rowsWritten", () => {
  assert.equal(d1.rowsWritten, db.rowsWritten)
})
