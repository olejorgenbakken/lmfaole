import assert from "node:assert/strict"
import { test } from "node:test"

import { need } from "./env.ts"

test("need gives the named values and names the missing ones, empty included", () => {
  assert.deepEqual(need(["A", "B"], { A: "1", B: "2", C: "3" }), { A: "1", B: "2" })
  assert.throws(() => need(["A", "B"], { A: "" }), /missing env: A, B/u)
})
