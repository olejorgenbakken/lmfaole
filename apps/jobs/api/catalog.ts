// Vercel Cron, every six hours at :15 (vercel.json): the public GitHub into the `site` schema. The work is src/catalog/run.ts.
import { cronHandler } from "../src/handler.ts"
import { runCatalog } from "../src/catalog/run.ts"

export default { fetch: cronHandler("catalog", runCatalog) }
