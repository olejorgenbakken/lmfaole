import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { isMissingTable } from '@lmfaole/web/d1'
import { migratedSqlite, sqliteD1 as d1 } from '@lmfaole/web/testing'

import { LIMITS, storedListens, storedSessions, storedWatching, type Window } from './stored.ts'

/** The activity job's D1 migrations, so the queries are tried against the tables as they are. */
const MIGRATIONS = new URL('../../../jobs/src/activity/migrations/', import.meta.url)
const database = (name: 'music' | 'watching' | 'gameplay', migrated = true) => migratedSqlite(new URL(`${name}/`, MIGRATIONS), migrated)

const at = (iso: string): number => Date.parse(iso) / 1000
/** November 2026 in Oslo. */
const NOVEMBER: Window = { start: at('2026-10-31T23:00:00Z'), end: at('2026-11-30T23:00:00Z'), first: '2026-11-01', next: '2026-12-01' }

test('before the migrations the databases cannot answer, and empty ones have nothing of the month', async () => {
  await assert.rejects(storedListens(d1(database('music', false)), NOVEMBER), (error) => isMissingTable(error))
  await assert.rejects(storedWatching(d1(database('watching', false)), NOVEMBER), (error) => isMissingTable(error))
  await assert.rejects(storedSessions(d1(database('gameplay', false)), NOVEMBER), (error) => isMissingTable(error))
  assert.deepEqual(await storedListens(d1(database('music')), NOVEMBER), [])
  assert.deepEqual(await storedWatching(d1(database('watching')), NOVEMBER), { watches: [], diary: [] })
  assert.deepEqual(await storedSessions(d1(database('gameplay')), NOVEMBER), [])
})

test('the listens are the month’s, newest first, with their album and release where they have them', async () => {
  const db = database('music')
  const listen = db.prepare('INSERT INTO listens (listened_at, artist, track, album, release_mbid) VALUES (?, ?, ?, ?, ?)')
  listen.run(at('2026-10-31T22:59:59Z'), 'Björk', 'Before', null, null)
  listen.run(at('2026-11-02T20:00:00Z'), 'Björk', 'Hyperballad', 'Post', 'b1a9c0e9-d987-4042-ae91-78d6a3267d69')
  listen.run(at('2026-11-02T20:05:00Z'), 'Björk', 'Isobel', 'Post', null)
  listen.run(at('2026-11-30T23:00:00Z'), 'Björk', 'After', null, null)
  assert.deepEqual(await storedListens(d1(db), NOVEMBER), [
    { at: at('2026-11-02T20:05:00Z'), artist: 'Björk', track: 'Isobel', album: 'Post', releaseMbid: null },
    { at: at('2026-11-02T20:00:00Z'), artist: 'Björk', track: 'Hyperballad', album: 'Post', releaseMbid: 'b1a9c0e9-d987-4042-ae91-78d6a3267d69' },
  ])
})

test('the listens are capped, so a heavy month is still one page', async () => {
  const db = database('music')
  const listen = db.prepare("INSERT INTO listens (listened_at, artist, track) VALUES (?, 'A', 'B')")
  for (let n = 0; n < LIMITS.listens + 5; n += 1) listen.run(NOVEMBER.start + n)
  assert.equal((await storedListens(d1(db), NOVEMBER)).length, LIMITS.listens)
})

test("Trakt's films and episodes carry the slug from the entry as Trakt gave it, and Letterboxd's diary is read by its days", async () => {
  const db = database('watching')
  const watch = db.prepare(
    'INSERT INTO watches (id, watched_at, action, type, title, show, season, episode, tmdb_id, raw) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  watch.run(1, at('2026-11-05T21:00:00Z'), 'watch', 'movie', 'Heat', null, null, null, 949, JSON.stringify({ movie: { ids: { slug: 'heat-1995' } } }))
  watch.run(2, at('2026-11-06T21:00:00Z'), 'watch', 'episode', 'Rix', 'Andor', 2, 5, 111, JSON.stringify({ show: { ids: { slug: 'andor' } } }))
  watch.run(3, at('2026-12-01T10:00:00Z'), 'watch', 'movie', 'Later', null, null, null, null, '{}')
  // An episode that lost its show is no line.
  watch.run(4, at('2026-11-07T21:00:00Z'), 'watch', 'episode', 'S1E1', null, 1, 1, null, '{}')
  const diary = db.prepare(
    'INSERT INTO letterboxd (id, kind, watched_on, title, year, rating, rewatch, liked, tmdb_id, link, poster, published_at, raw) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)',
  )
  diary.run(
    'letterboxd-review-1',
    'review',
    '2026-11-05',
    'Heat',
    1995,
    4.5,
    1,
    949,
    'https://letterboxd.com/x/film/heat/',
    'https://a.ltrbxd.com/heat.jpg',
    at('2026-11-05T22:00:00Z'),
    '',
  )
  diary.run('letterboxd-watch-2', 'watch', '2026-12-01', 'Later', null, null, 0, null, 'https://letterboxd.com/x/film/later/', null, 0, '')
  diary.run('letterboxd-watch-3', 'watch', '2026-10-31', 'Before', null, null, 0, null, 'https://letterboxd.com/x/film/before/', null, 0, '')
  assert.deepEqual(await storedWatching(d1(db), NOVEMBER), {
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
})

test('a session of play is the view’s, by when it was last seen, with its game’s name; RetroAchievements counts no minutes', async () => {
  const db = database('gameplay')
  db.exec(`INSERT INTO games (source, game_id, name, updated_at) VALUES ('steam', '753640', 'Outer Wilds', 0), ('ra', '1234', 'Super Metroid', 0);
    INSERT INTO play_events (source, game_id, at, minutes_added, baseline) VALUES
      ('steam', '753640', ${at('2026-11-01T10:00:00Z')}, 600, 1),
      ('steam', '753640', ${at('2026-11-10T18:00:00Z')}, 60, 0),
      ('steam', '753640', ${at('2026-11-10T20:00:00Z')}, 45, 0),
      ('ra', '1234', ${at('2026-11-12T19:00:00Z')}, NULL, 0),
      ('steam', '753640', ${at('2026-12-01T10:00:00Z')}, 30, 0);`)
  assert.deepEqual(await storedSessions(d1(db), NOVEMBER), [
    { source: 'ra', gameId: 1234, at: at('2026-11-12T19:00:00Z'), minutes: null, name: 'Super Metroid' },
    { source: 'steam', gameId: 753640, at: at('2026-11-10T20:00:00Z'), minutes: 105, name: 'Outer Wilds' },
  ])
})
