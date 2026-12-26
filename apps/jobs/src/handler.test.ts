import assert from "node:assert/strict"
import { test } from "node:test"

import { authorized, cronHandler } from "./handler.ts"

const request = (init: RequestInit = {}): Request => new Request("https://jobs.example/api/activity", init)

test("only the bearer secret Vercel Cron sends is authorized, and no secret refuses everyone", () => {
  assert.equal(authorized(request({ headers: { authorization: "Bearer s3cret" } }), "s3cret"), true)
  assert.equal(authorized(request({ headers: { authorization: "Bearer wrong" } }), "s3cret"), false)
  assert.equal(authorized(request(), "s3cret"), false)
  assert.equal(authorized(request({ headers: { authorization: "Bearer s3cret" } }), ""), false)
  assert.equal(authorized(request({ headers: { authorization: "Bearer " } }), ""), false)
})

test("a handler runs the job for an authorized GET and answers what it did", async () => {
  process.env.CRON_SECRET = "s3cret"
  try {
    const handler = cronHandler("activity", async () => ({ fetched: 3 }))
    const ok = await handler(request({ headers: { authorization: "Bearer s3cret" } }))
    assert.equal(ok.status, 200)
    assert.deepEqual(await ok.json().then(({ job, ok: done, result }) => ({ job, done, result })), { job: "activity", done: true, result: { fetched: 3 } })
    assert.equal((await handler(request())).status, 401)
    assert.equal((await handler(request({ method: "POST", headers: { authorization: "Bearer s3cret" } }))).status, 405)
    const failed = cronHandler("catalog", async () => {
      throw new Error("GitHub said no")
    })
    const answer = await failed(request({ headers: { authorization: "Bearer s3cret" } }))
    assert.equal(answer.status, 500)
    assert.match(JSON.stringify(await answer.json()), /GitHub said no/u)
  } finally {
    delete process.env.CRON_SECRET
  }
})
