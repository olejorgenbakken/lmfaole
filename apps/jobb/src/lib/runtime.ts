/**
 * The server's end of `stored.ts`: what `/jobb/` reads from the `site` schema in Supabase Postgres. Where it has nothing yet (the catalog
 * has not run, the migration is not applied) or cannot answer, a year has no items, so the page says there are none yet rather than fail.
 * Only ever reads.
 */

import { readOr } from '@lmfaole/web/db'

import { type GithubItem, storedItems } from './stored'
import type { YearWindow } from './stream'

export const currentItems = (window: YearWindow): Promise<GithubItem[]> =>
  readOr({ schema: 'site', what: `site: the items of ${window.year}`, ask: (db) => storedItems(db, window.from, window.to), fallback: [] })
