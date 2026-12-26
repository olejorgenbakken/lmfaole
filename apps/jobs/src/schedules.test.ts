/** The schedules in vercel.json are the ones the scheduler Worker ran (`workers/scheduler/src/jobs.ts`, deleted in the move): each job
 *  at the same UTC times, so a cutover changes where a job runs, not when. Vercel reads the expressions itself; this holds them to
 *  the times the README promises. */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { matches } from "@lmfaole/worker/cron"
import { field, isFields, list, text } from "@lmfaole/worker/json"

const vercel: unknown = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"))
const crons = new Map(list(field(vercel, "crons")).flatMap((cron) => (isFields(cron) ? [[text(cron.path) ?? "", text(cron.schedule) ?? ""]] : [])))

test("every job has its cron, at the times the scheduler ran it", () => {
  assert.deepEqual(
    [...crons].toSorted(([a], [b]) => a.localeCompare(b)),
    [
      ["/api/activity", "0 */3 * * *"],
      ["/api/catalog", "15 */6 * * *"],
      ["/api/likes-sync", "0 5 * * 1"],
    ],
  )
  const due = (path: string, at: string): boolean => matches(crons.get(path) ?? "", new Date(at))
  // 2026-12-28 is a Monday.
  assert.equal(due("/api/activity", "2026-12-28T03:00:00Z"), true)
  assert.equal(due("/api/activity", "2026-12-28T04:00:00Z"), false)
  assert.equal(due("/api/catalog", "2026-12-28T06:15:00Z"), true)
  assert.equal(due("/api/catalog", "2026-12-28T06:00:00Z"), false)
  assert.equal(due("/api/likes-sync", "2026-12-28T05:00:00Z"), true)
  assert.equal(due("/api/likes-sync", "2026-12-29T05:00:00Z"), false)
})
