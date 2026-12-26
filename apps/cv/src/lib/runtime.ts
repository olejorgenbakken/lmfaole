/**
 * The server's end of `stored.ts`: the CV from the `site` schema in Supabase Postgres, or, while it has none (the import has not run, the
 * migration is not applied) or cannot answer, the checked-in snapshot `src/data/cv.json`, so the page looks as it did before there was a
 * database. Only ever reads.
 */

import { readOr } from '@lmfaole/web/db'

import snapshot from '../data/cv.json'
import type { Cv } from './cv'
import { storedCv } from './stored'

export const currentCv = async (): Promise<Cv> => (await readOr({ schema: 'site', what: 'site: the CV', ask: storedCv, fallback: null })) ?? snapshot
