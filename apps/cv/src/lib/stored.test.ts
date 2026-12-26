// The mapping (`cvOf`) and the queries' shape. There is no SQLite stand-in any more: the database is Postgres, so the queries are held to
// the Postgres they must be (placeholders, ILIKE, NULLS LAST, bigint casts) and the rows they return are handed to the pure mapping here.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Row } from '@lmfaole/web/db'

import SNAPSHOT from '../data/cv.json' with { type: 'json' }
import type { Cv } from './cv.ts'
import { type CvRows, cvOf, SQL } from './stored.ts'

const byFraDesc = (a: Row, b: Row): number => String(b['fra'] ?? '').localeCompare(String(a['fra'] ?? '')) || Number(b['id']) - Number(a['id'])

/** The rows the queries return for the snapshot, in the order the queries return them (newest first), as `scripts/import-site.ts` writes them. */
function rowsOf(cv: Cv): CvRows {
  assert.ok(cv.person !== null, 'the snapshot has a person')
  const employers: Row[] = []
  const positions: Row[] = []
  const projects: Row[] = []
  let position = 0
  let project = 0
  cv.employers.forEach((employer, e) => {
    employers.push({ id: e + 1, navn: employer.navn, sted: employer.sted })
    for (const role of employer.roles) {
      const id = ++position
      positions.push({ id, arbeidsgiver_id: e + 1, aar: role.aar, fra: role.fra, til: role.til, tittel: role.tittel, beskrivelse: role.beskrivelse })
      for (const p of role.projects) {
        const sha = p.github?.commit.url.split('/').at(-1) ?? null
        projects.push({
          id: ++project,
          stilling_id: id,
          aar: p.aar,
          fra: p.fra,
          til: p.til,
          navn: p.navn,
          tittel: p.tittel,
          url: p.url,
          beskrivelse: p.beskrivelse,
          commit_repo: p.github?.repo ?? null,
          commit_sha: sha,
          commit_message: p.github?.commit.message ?? null,
          commit_at: p.github === null ? null : Date.parse(p.github.commit.at) / 1000,
        })
      }
    }
  })
  return {
    person: [{ ...cv.person }],
    employers,
    positions: positions.toSorted(byFraDesc),
    // The grunnskole rows are the query's to leave out (ILIKE below), so they never reach the mapping.
    education: cv.education.map((education) => ({ ...education })),
    projects: projects.toSorted(byFraDesc),
    links: cv.links.map((link) => ({ ...link })),
  }
}

test('no rows, and a person with no employer, have no CV: the snapshot is shown in both cases', () => {
  assert.equal(cvOf({ person: [], employers: [], positions: [], education: [], projects: [], links: [] }), null)
  const onlyPerson = rowsOf(SNAPSHOT)
  assert.equal(cvOf({ ...onlyPerson, employers: [], positions: [] }), null)
})

test('the imported rows give the snapshot back: the same shape, order and commits', () => {
  assert.deepEqual(cvOf(rowsOf(SNAPSHOT)), SNAPSHOT)
})

test('a project without a public commit has no GitHub part; an employer without a role and a role-less project are left out', () => {
  const cv = cvOf({
    person: [{ navn: 'Ole Jørgen Bakken', tittel: 'Utvikler', arbeidsgiver: 'Fremtind', sted: 'Oslo' }],
    employers: [
      { id: 1, navn: 'Fremtind', sted: 'Oslo' },
      { id: 2, navn: 'Uten rolle', sted: null },
    ],
    positions: [{ id: 1, arbeidsgiver_id: 1, aar: 2024, fra: '2024-05-01', til: null, tittel: 'Frontend-utvikler', beskrivelse: null }],
    education: [],
    projects: [
      {
        stilling_id: 1,
        aar: 2025,
        fra: '2025-01-01',
        til: null,
        navn: 'Jøkul',
        tittel: null,
        url: null,
        beskrivelse: null,
        commit_repo: 'fremtind/jokul',
        commit_sha: 'abc123',
        commit_message: 'fix: noe',
        commit_at: 1763384135,
      },
      {
        stilling_id: 1,
        aar: 2024,
        fra: '2024-06-01',
        til: null,
        navn: 'Intern',
        tittel: null,
        url: null,
        beskrivelse: null,
        commit_repo: null,
        commit_sha: null,
        commit_message: null,
        commit_at: null,
      },
      { stilling_id: 99, aar: 2020, fra: null, til: null, navn: 'Borte', tittel: null, url: null, beskrivelse: null },
    ],
    links: [],
  })
  assert.deepEqual(
    cv?.employers.map((employer) => employer.navn),
    ['Fremtind'],
  )
  assert.deepEqual(cv?.employers[0]?.roles[0]?.projects, [
    {
      aar: 2025,
      fra: '2025-01-01',
      til: null,
      navn: 'Jøkul',
      tittel: null,
      url: null,
      beskrivelse: null,
      github: { repo: 'fremtind/jokul', commit: { message: 'fix: noe', at: '2025-11-17T12:55:35Z', url: 'https://github.com/fremtind/jokul/commit/abc123' } },
    },
    { aar: 2024, fra: '2024-06-01', til: null, navn: 'Intern', tittel: null, url: null, beskrivelse: null, github: null },
  ])
  assert.deepEqual(cv?.education, [])
  assert.deepEqual(cv?.links, [])
})

test('the queries are Postgres: no SQLite placeholders, ILIKE for grunnskole, NULLS LAST, the bigint commit time cast', () => {
  for (const sql of Object.values(SQL)) assert.ok(!sql.includes('?'), sql)
  assert.match(SQL.education, /NOT ILIKE 'Grunnskole%'/u)
  for (const sql of [SQL.positions, SQL.education, SQL.projects]) assert.match(sql, /fra DESC NULLS LAST/u)
  assert.match(SQL.projects, /committed_at::float8 AS commit_at/u)
})
