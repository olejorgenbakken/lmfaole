// The queries are Postgres now (`packages/db/{music,watching,gameplay}/migrations-pg`), read through `@lmfaole/web/db`: there is no SQLite
// stand-in for them, so a fake `Database` hands back fixture rows and records what was asked. What is held here is the mapping (a row that
// cannot make a line is left out; a `bigint` as text, a boolean flag and a `date` as a `Date` all map) and the SQL's shape (schema-qualified,
// `$1`-bound, capped, the slug out of `raw` as jsonb). That the SQL runs against the real schema is the migrations' own check at cutover.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import type { Database, Param, Row } from '@lmfaole/web/db'

import { diaryEntryOf, gameSessionOf, LIMITS, listenOf, SQL, storedListens, storedSessions, storedWatching, traktWatchOf, type Window } from './stored.ts'

const at = (iso: string): number => Date.parse(iso) / 1000
/** November 2026 in Oslo. */
const NOVEMBER: Window = { start: at('2026-10-31T23:00:00Z'), end: at('2026-11-30T23:00:00Z'), first: '2026-11-01', next: '2026-12-01' }

interface Asked {
  sql: string
  params: readonly Param[]
}

/**
 * A `Database` that answers from fixtures keyed by a word in the SQL, and records every query. It speaks both shapes `readAll` may use
 * (a prepared statement asked in a batch, or a query with its params), so the test holds the mapping, not the shared package's plumbing.
 */
function fakeDatabase(fixtures: Record<string, Row[]>): { db: Database; asked: Asked[] } {
  const asked: Asked[] = []
  const rowsFor = (sql: string, params: readonly Param[]): Row[] => {
    asked.push({ sql, params })
    const key = Object.keys(fixtures).find((word) => sql.includes(word))
    return key === undefined ? [] : (fixtures[key] ?? [])
  }
  const statement = (sql: string, params: readonly Param[] = []) => ({
    bind: (...values: Param[]) => statement(sql, values),
    all: async () => ({ results: rowsFor(sql, params) }),
    run: async () => ({ results: rowsFor(sql, params) }),
    first: async () => rowsFor(sql, params)[0] ?? null,
  })
  const db = {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: { all(): Promise<{ results: Row[] }> }[]) => Promise.all(statements.map((one) => one.all())),
    query: async (sql: string, params: readonly Param[] = []) => rowsFor(sql, params),
  }
  return { db, asked }
}

test('the listens are the month’s rows mapped, newest first as asked, with album and release where they have them', async () => {
  const { db, asked } = fakeDatabase({
    'music.listens': [
      { listened_at: String(at('2026-11-02T20:05:00Z')), artist: 'Björk', track: 'Isobel', album: 'Post', release_mbid: null },
      { listened_at: at('2026-11-02T20:00:00Z'), artist: 'Björk', track: 'Hyperballad', album: 'Post', release_mbid: 'b1a9c0e9-d987-4042-ae91-78d6a3267d69' },
      { listened_at: null, artist: 'Björk', track: 'No time', album: null, release_mbid: null },
    ],
  })
  assert.deepEqual(await storedListens(db, NOVEMBER), [
    { at: at('2026-11-02T20:05:00Z'), artist: 'Björk', track: 'Isobel', album: 'Post', releaseMbid: null },
    { at: at('2026-11-02T20:00:00Z'), artist: 'Björk', track: 'Hyperballad', album: 'Post', releaseMbid: 'b1a9c0e9-d987-4042-ae91-78d6a3267d69' },
  ])
  assert.deepEqual(
    asked.map((one) => one.params),
    [[NOVEMBER.start, NOVEMBER.end]],
  )
})

test("Trakt's films and episodes carry the slug the SQL took out of `raw`, and Letterboxd's diary is read by its days", async () => {
  const { db, asked } = fakeDatabase({
    'watching.watches': [
      { id: 2, watched_at: at('2026-11-06T21:00:00Z'), type: 'episode', title: 'Rix', show: 'Andor', season: 2, episode: 5, tmdb_id: 111, slug: 'andor' },
      { id: 1, watched_at: at('2026-11-05T21:00:00Z'), type: 'movie', title: 'Heat', show: null, season: null, episode: null, tmdb_id: 949, slug: 'heat-1995' },
      // An episode that lost its show is no line.
      { id: 4, watched_at: at('2026-11-07T21:00:00Z'), type: 'episode', title: 'S1E1', show: null, season: 1, episode: 1, tmdb_id: null, slug: null },
    ],
    'watching.letterboxd': [
      {
        id: 'letterboxd-review-1',
        watched_on: new Date('2026-11-05T00:00:00Z'),
        published_at: at('2026-11-05T22:00:00Z'),
        title: 'Heat',
        year: 1995,
        rating: 4.5,
        rewatch: true,
        tmdb_id: 949,
        link: 'https://letterboxd.com/x/film/heat/',
        poster: 'https://a.ltrbxd.com/heat.jpg',
      },
    ],
  })
  assert.deepEqual(await storedWatching(db, NOVEMBER), {
    watches: [
      { id: 2, at: at('2026-11-06T21:00:00Z'), kind: 'episode', title: 'Rix', show: 'Andor', season: 2, episode: 5, tmdbId: 111, slug: 'andor' },
      { id: 1, at: at('2026-11-05T21:00:00Z'), kind: 'film', title: 'Heat', show: null, season: null, episode: null, tmdbId: 949, slug: 'heat-1995' },
    ],
    diary: [
      {
        id: 'letterboxd-review-1',
        day: '2026-11-05',
        publishedAt: at('2026-11-05T22:00:00Z'),
        title: 'Heat',
        year: 1995,
        rating: 4.5,
        rewatch: true,
        tmdbId: 949,
        link: 'https://letterboxd.com/x/film/heat/',
        poster: 'https://a.ltrbxd.com/heat.jpg',
      },
    ],
  })
  assert.deepEqual(
    asked.map((one) => one.params),
    [
      [NOVEMBER.start, NOVEMBER.end],
      [NOVEMBER.first, NOVEMBER.next],
    ],
  )
})

test('a session of play is the view’s, by when it was last seen, with its game’s name; RetroAchievements counts no minutes', async () => {
  const { db } = fakeDatabase({
    'gameplay.sessions': [
      { source: 'ra', game_id: '1234', last_seen: String(at('2026-11-12T19:00:00Z')), minutes: null, name: 'Super Metroid' },
      { source: 'steam', game_id: '753640', last_seen: at('2026-11-10T20:00:00Z'), minutes: '105', name: 'Outer Wilds' },
      { source: 'psn', game_id: '1', last_seen: at('2026-11-10T20:00:00Z'), minutes: 5, name: 'Not a line here' },
    ],
  })
  assert.deepEqual(await storedSessions(db, NOVEMBER), [
    { source: 'ra', gameId: 1234, at: at('2026-11-12T19:00:00Z'), minutes: null, name: 'Super Metroid' },
    { source: 'steam', gameId: 753640, at: at('2026-11-10T20:00:00Z'), minutes: 105, name: 'Outer Wilds' },
  ])
})

test('an empty schema has nothing of the month, and a row that cannot make a line maps to nothing', async () => {
  const { db } = fakeDatabase({})
  assert.deepEqual(await storedListens(db, NOVEMBER), [])
  assert.deepEqual(await storedWatching(db, NOVEMBER), { watches: [], diary: [] })
  assert.deepEqual(await storedSessions(db, NOVEMBER), [])
  assert.equal(listenOf({ listened_at: 1, artist: '', track: 'x' }), null)
  assert.equal(traktWatchOf({ id: 1, watched_at: 1, type: 'show', title: 'x' }), null)
  assert.equal(diaryEntryOf({ id: 'x', watched_on: '05.11.2026', title: 'x', link: 'https://x' }), null)
  assert.equal(gameSessionOf({ source: 'steam', game_id: '0', last_seen: 1, name: 'x' }), null)
})

test('the SQL is Postgres: schema-qualified, $1-bound, capped, and no SQLite left in it', () => {
  assert.ok(SQL.listens.includes('FROM music.listens'))
  assert.ok(SQL.watches.includes('FROM watching.watches'))
  assert.ok(SQL.diary.includes('FROM watching.letterboxd'))
  assert.ok(SQL.sessions.includes('gameplay.sessions') && SQL.sessions.includes('gameplay.games'))
  for (const sql of Object.values(SQL)) {
    assert.ok(sql.includes('$1') && sql.includes('$2'), sql)
    assert.ok(!sql.includes('?'), sql)
    assert.ok(!/json_extract|strftime|unixepoch/iu.test(sql), sql)
  }
  assert.ok(SQL.watches.includes("raw::jsonb -> 'movie' -> 'ids' ->> 'slug'"))
  assert.ok(SQL.listens.includes(`LIMIT ${LIMITS.listens}`))
  assert.ok(SQL.watches.includes(`LIMIT ${LIMITS.watches}`))
  assert.ok(SQL.diary.includes(`LIMIT ${LIMITS.diary}`))
  assert.ok(SQL.sessions.includes(`LIMIT ${LIMITS.sessions}`))
})
