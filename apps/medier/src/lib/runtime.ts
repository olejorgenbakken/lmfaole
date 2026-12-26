/**
 * The server's end of `stored.ts` and `stream.ts` on Vercel: the stream of a view, read from the Supabase Postgres schemas `music`, `watching`
 * and `gameplay` (`packages/db/{music,watching,gameplay}/migrations-pg`), only those the view's kind needs, all at once. A schema that is not
 * configured (no database env in `astro dev`), has not got its tables yet or cannot answer gives no lines (`readOr` of `@lmfaole/web/db`: anything
 * but a missing table is logged), so one that fails never takes the others' lines with it. Only ever reads, and never asks a source itself: a line
 * that needs more than the schemas have is a link out.
 */

import { type Database, readOr } from '@lmfaole/web/db'

import { storedListens, storedSessions, storedWatching } from './stored.ts'
import { needs, type StreamData, type StreamView, windowOf } from './stream.ts'

/** The schemas the stream reads, one per kind. */
export type Schema = 'music' | 'watching' | 'gameplay'

/** A schema, or `fallback` where it cannot answer; a failure is logged by the schema's name. */
const read = <T>(schema: Schema, ask: (db: Database) => Promise<T>, fallback: T): Promise<T> =>
  readOr({ schema, what: `${schema}: the stream`, ask, fallback })

/** What the view's month has of its kind, from each schema it needs. */
export async function streamData(view: StreamView): Promise<StreamData> {
  const window = windowOf(view.month)
  const wanted = needs(view.type)
  const [listens, watching, sessions] = await Promise.all([
    wanted.music ? read('music', (db) => storedListens(db, window), []) : [],
    wanted.watching ? read('watching', (db) => storedWatching(db, window), { watches: [], diary: [] }) : { watches: [], diary: [] },
    wanted.games ? read('gameplay', (db) => storedSessions(db, window), []) : [],
  ])
  return { listens, ...watching, sessions }
}
