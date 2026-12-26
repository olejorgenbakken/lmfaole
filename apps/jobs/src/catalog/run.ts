/** The catalog job: every six hours, at :15 (vercel.json), it copies the owner's public GitHub into the `site` schema. It was the
 *  `catalog` Worker and has no page of its own. */

import { jobFetch } from "@lmfaole/worker/fetch"
import { counted, settle } from "@lmfaole/worker/scheduled"

import { schema } from "../env.ts"
import { syncGithub } from "./github-sync.ts"

export async function runCatalog(scheduledTime: number = Date.now()): Promise<void> {
  const run = counted(jobFetch())
  const site = run.database(schema("site"))
  try {
    await settle([
      syncGithub(site, {
        user: process.env.GITHUB_USER ?? "lmfaole",
        firstYear: Number(process.env.GITHUB_FIRST_YEAR ?? 2018),
        // Fine-grained, public repositories read-only. Without it the calendar is skipped and GitHub is asked without a name, from
        // addresses others share, so it is the one secret a run can do without.
        token: process.env.GITHUB_TOKEN,
        fetch: run.fetch,
        scheduledTime,
        log: console.info,
      }),
    ])
  } finally {
    console.info(`catalog: ${run.count()} calls`)
  }
}
