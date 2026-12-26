import assert from 'node:assert/strict'
import { test } from 'node:test'

import { database, env, isMissingTable, num, numberedPlaceholders, optional, readAll, readOr, str, type Database } from './db.ts'

/** A database that answers from a table of its queries, and remembers the order it was asked in: no Supabase in a test. */
function fakeDatabase(rows: Record<string, Record<string, unknown>[]>): Database & { asked: string[] } {
  const asked: string[] = []
  const statement = (sql: string, _params: unknown[] = []) => ({
    bind: (...values: never[]) => statement(sql, values),
    all: async () => {
      asked.push(sql)
      const results = rows[sql] ?? []
      return { results, count: results.length }
    },
    run: async () => {
      asked.push(sql)
      return { results: [], count: 1 }
    },
    first: async () => (rows[sql] ?? [])[0] ?? null,
  })
  return {
    asked,
    prepare: (sql) => statement(sql),
    batch: async (statements) => {
      const answers = []
      for (const one of statements) answers.push(await one.all())
      return answers
    },
  }
}

test('a batch gives the rows of each query in order, with its parameters', async () => {
  const db = fakeDatabase({ 'SELECT name FROM t ORDER BY id': [{ name: 'a' }, { name: 'b' }], 'SELECT id FROM t WHERE name = ?': [{ id: 2 }] })
  const answers = await readAll(db, ['SELECT name FROM t ORDER BY id', { sql: 'SELECT id FROM t WHERE name = ?', params: ['b'] }])
  assert.deepEqual(answers, [[{ name: 'a' }, { name: 'b' }], [{ id: 2 }]])
  assert.deepEqual(db.asked, ['SELECT name FROM t ORDER BY id', 'SELECT id FROM t WHERE name = ?'])
})

test('? placeholders are numbered for Postgres, and a ? in a string, a name or a comment is left alone', () => {
  assert.equal(numberedPlaceholders('SELECT * FROM t WHERE a = ? AND b = ?'), 'SELECT * FROM t WHERE a = $1 AND b = $2')
  assert.equal(
    numberedPlaceholders('SELECT \'?\' AS q, "a?b" FROM t WHERE a = ? -- why?\n/* ? */ AND b = ?'),
    'SELECT \'?\' AS q, "a?b" FROM t WHERE a = $1 -- why?\n/* ? */ AND b = $2',
  )
  assert.equal(numberedPlaceholders("SELECT 'it''s ?' FROM t WHERE a = ?"), "SELECT 'it''s ?' FROM t WHERE a = $1")
  assert.equal(numberedPlaceholders('SELECT 1'), 'SELECT 1')
})

test('without SUPABASE_DB_URL there is no database, and the fallback is shown; a schema that is not a name is refused', async (t) => {
  const before = process.env['SUPABASE_DB_URL']
  delete process.env['SUPABASE_DB_URL']
  t.after(() => {
    if (before === undefined) delete process.env['SUPABASE_DB_URL']
    else process.env['SUPABASE_DB_URL'] = before
  })
  assert.equal(env('SUPABASE_DB_URL'), undefined)
  assert.equal(database('site'), null)
  assert.equal(await readOr({ schema: 'site', what: 'site: x', ask: async () => 1, fallback: 0 }), 0)
  assert.throws(() => database('site; drop table t'), /not a schema name/)
})

test('with a database, what is asked; a missing table or a failure, the fallback, and only a failure is logged', async (t) => {
  const before = process.env['SUPABASE_DB_URL']
  // Never connected to: `ask` answers (or throws) itself, and `database` only builds the client.
  process.env['SUPABASE_DB_URL'] = 'postgres://user:password@pooler.example.invalid:6543/postgres'
  t.after(() => {
    if (before === undefined) delete process.env['SUPABASE_DB_URL']
    else process.env['SUPABASE_DB_URL'] = before
  })
  const logged = t.mock.method(console, 'error', () => {})
  assert.equal(database('site'), database('site'), 'one Database for a schema while the process lives')
  assert.notEqual(database('site'), database('music'))
  assert.equal(await readOr({ schema: 'site', what: 'site: x', ask: async () => 1, fallback: 0 }), 1)
  const missing = Object.assign(new Error('relation "t" does not exist'), { code: '42P01' })
  assert.equal(
    await readOr({
      schema: 'site',
      what: 'site: x',
      ask: async () => {
        throw missing
      },
      fallback: 0,
    }),
    0,
  )
  assert.equal(logged.mock.callCount(), 0)
  assert.equal(
    await readOr({
      schema: 'site',
      what: 'site: x',
      ask: async () => {
        throw new Error('Supabase down')
      },
      fallback: 0,
    }),
    0,
  )
  assert.equal(logged.mock.callCount(), 1)
  assert.equal(logged.mock.calls[0]?.arguments[0], 'site: x could not be read from Supabase')
})

test('a table that is not there reads as empty; any other failure is thrown', async () => {
  assert.ok(isMissingTable(Object.assign(new Error('relation "cv_person" does not exist'), { code: '42P01' })))
  assert.ok(isMissingTable(new Error('relation "cv_person" does not exist')))
  // SQLite's, for a test's stand-in and a read not yet migrated.
  assert.ok(isMissingTable(new Error('D1_ERROR: no such table: cv_person: SQLITE_ERROR')))
  assert.ok(!isMissingTable(new Error('permission denied for table cv_person')))
  assert.deepEqual(await optional(Promise.reject(new Error('relation "x" does not exist'))), [])
  await assert.rejects(optional(Promise.reject(new Error('Supabase down'))), /Supabase down/)
})

test('a number (Postgres gives a bigint and a numeric as a string) or a non-empty string, or null', () => {
  assert.equal(num(3), 3)
  assert.equal(num(3n), 3)
  assert.equal(num('3'), 3)
  assert.equal(num('3.5'), 3.5)
  assert.equal(num(Number.NaN), null)
  assert.equal(num(''), null)
  assert.equal(num('tre'), null)
  assert.equal(num(null), null)
  assert.equal(str('a'), 'a')
  assert.equal(str(''), null)
  assert.equal(str(1), null)
})
