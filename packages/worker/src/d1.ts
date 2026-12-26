/** Deprecated: D1 is gone from the jobs: the interface lives in `db.ts` now, over Postgres in Supabase. This file only hands it on under
 *  the old name while `packages/web` and the apps still import it; it goes when they read Supabase too. */

export { rowsWritten, type Database, type Row, type Statement } from "./db.ts"
