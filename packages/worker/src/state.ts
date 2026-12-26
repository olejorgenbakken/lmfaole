/** Small state a job keeps between runs (a cursor, a rotated refresh token): key/value rows in the `state` table of the job's own schema,
 *  where Cloudflare KV was. The table is the one every schema already has for its sync cursors (`key`, `value`); `apps/jobs`' migration
 *  makes it in the `jobs` schema for likes-sync. A value is text, as it was in KV, so a job's own parsing of it does not change. */

import type { Database } from "./db.ts"
import { text } from "./json.ts"

/** Where a run keeps what it needs the next time. */
export interface Store {
  get(key: string): Promise<string | null>
  put(key: string, value: string): Promise<void>
}

export function stateStore(db: Database): Store {
  return {
    async get(key) {
      const row = await db.prepare("SELECT value FROM state WHERE key = ?").bind(key).first()
      return text(row?.value) ?? null
    },
    async put(key, value) {
      await db.prepare("INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value").bind(key, value).run()
    },
  }
}
