// The mapping (`itemOf`, `itemsOf`) and the query's shape. There is no SQLite stand-in any more: the database is Postgres, so the query
// is held to the Postgres it must be ($n placeholders, bigint casts) and its rows are handed to the pure mapping here.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Row } from '@lmfaole/web/db'

import { itemOf, itemsOf, SQL, YEAR_LIMIT } from './stored.ts'

const at = (iso: string): number => Date.parse(iso) / 1000

/** A year's rows as the query returns them, newest first: `workers/catalog`'s, GitHub's id, merged as 0 or 1, times in epoch seconds. */
const YEAR_2025: Row[] = [
  {
    id: 4,
    kind: 'issue',
    repo: 'navikt/aksel',
    number: 2000,
    title: 'Dokumentasjon mangler',
    state: 'closed',
    merged: 0,
    created_at: at('2025-11-30T12:00:00Z'),
    closed_at: at('2025-12-01T12:00:00Z'),
  },
  {
    id: 3,
    kind: 'pr',
    repo: 'fremtind/jokul',
    number: 4101,
    title: 'Fiks kontrasten',
    state: 'closed',
    merged: 0,
    created_at: at('2025-06-01T10:00:00Z'),
    closed_at: at('2025-06-03T10:00:00Z'),
  },
  {
    id: 2,
    kind: 'issue',
    repo: 'fremtind/jokul',
    number: 4100,
    title: 'Feil kontrast i knapp',
    state: 'open',
    merged: 0,
    created_at: at('2025-06-01T09:00:00Z'),
    closed_at: null,
  },
  {
    id: 7,
    kind: 'pr',
    repo: 'navikt/aksel/../../evil',
    number: 3,
    title: 'Ikke en adresse',
    state: 'open',
    merged: 0,
    created_at: at('2025-03-01T00:00:00Z'),
    closed_at: null,
  },
  {
    id: 1,
    kind: 'pr',
    repo: 'navikt/aksel',
    number: 1798,
    title: 'Ikon label og tekstendringer',
    state: 'closed',
    merged: 1,
    created_at: at('2025-02-09T13:00:00Z'),
    closed_at: at('2025-02-10T08:00:00Z'),
  },
]

test('an empty year has nothing', () => {
  assert.deepEqual(itemsOf([]), [])
})

test('a year is what was opened in it, newest first, one row per item, each with its address on GitHub', () => {
  const items = itemsOf(YEAR_2025)
  assert.deepEqual(
    items.map((item) => [item.id, item.state, item.href]),
    [
      [4, 'closed', 'https://github.com/navikt/aksel/issues/2000'],
      [3, 'closed', 'https://github.com/fremtind/jokul/pull/4101'],
      [2, 'open', 'https://github.com/fremtind/jokul/issues/4100'],
      [1, 'merged', 'https://github.com/navikt/aksel/pull/1798'],
    ],
  )
  assert.deepEqual(items.at(-1), {
    id: 1,
    kind: 'pr',
    repo: 'navikt/aksel',
    number: 1798,
    title: 'Ikon label og tekstendringer',
    state: 'merged',
    href: 'https://github.com/navikt/aksel/pull/1798',
    openedAt: '2025-02-09T13:00:00.000Z',
    closedAt: '2025-02-10T08:00:00.000Z',
  })
  assert.equal(items.find((item) => item.id === 2)?.closedAt, null)
})

test('a row that cannot make an address, or is not a pull request or an issue, is left out', () => {
  const row = { id: 1, kind: 'pr', repo: 'navikt/aksel', number: 1, title: 'Tittel', state: 'open', merged: 0, created_at: 1, closed_at: null }
  assert.notEqual(itemOf(row), null)
  for (const change of [
    { repo: 'navikt/aksel/pull' },
    { repo: 'https://evil.example/x' },
    { repo: 'aksel' },
    { kind: 'discussion' },
    { number: 0 },
    { number: 1.5 },
    { title: '' },
    { created_at: null },
    { id: 'x' },
  ])
    assert.equal(itemOf({ ...row, ...change }), null, JSON.stringify(change))
})

test('only a pull request is merged; a merged one is never open, and an open one has no closing time', () => {
  const row = { id: 1, kind: 'issue', repo: 'a/b', number: 1, title: 'T', state: 'closed', merged: 1, created_at: 1, closed_at: 2 }
  assert.equal(itemOf(row)?.state, 'closed')
  assert.equal(itemOf({ ...row, kind: 'pr', state: 'open' })?.state, 'merged')
  assert.equal(itemOf({ ...row, state: 'open', merged: 0 })?.closedAt, null)
})

test('the query is Postgres: $n placeholders for the year, the bigint id and times cast, newest first with the id breaking ties', () => {
  assert.ok(!SQL.year.includes('?'), SQL.year)
  assert.match(SQL.year, /created_at >= \$1 AND created_at < \$2/u)
  assert.match(SQL.year, /id::float8 AS id/u)
  assert.match(SQL.year, /created_at::float8 AS created_at, closed_at::float8 AS closed_at/u)
  assert.match(SQL.year, new RegExp(`ORDER BY created_at DESC, id DESC LIMIT ${YEAR_LIMIT}$`, 'u'))
})
