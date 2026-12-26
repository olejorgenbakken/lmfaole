// The mappings (`ownerOf`, `githubOf`, `glossaryOf`) and the queries' shape. There is no SQLite stand-in any more: the database is
// Postgres, so the queries are held to the Postgres they must be ($n placeholders, bigint casts) and their rows are handed in here.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { OWNER } from './profile.ts'
import { githubOf, glossaryOf, LATEST_PULLS, OWN_FRONT_PAGE, ownerOf, SQL } from './stored.ts'

const at = (iso: string): number => Date.parse(iso) / 1000

test('with no rows the front page is its own words and nothing more', () => {
  assert.deepEqual(ownerOf([], []), OWNER)
  assert.equal(githubOf([], [], []), null)
  assert.deepEqual(glossaryOf([]), [])
  assert.deepEqual(OWN_FRONT_PAGE, { owner: OWNER, github: null, glossary: false })
})

test("the name is the CV person's, and the role the newest position that goes on, at its employer", () => {
  // The role query returns that one row (til IS NULL, newest first); the mapping joins it into «… hos …».
  assert.deepEqual(ownerOf([{ navn: 'Navn fra CV-en' }], [{ tittel: 'Senior frontend-utvikler', arbeidsgiver: 'Fremtind' }]), {
    name: 'Navn fra CV-en',
    role: 'Senior frontend-utvikler hos Fremtind',
  })
})

test("a person without a position that goes on keeps the page's own role", () => {
  assert.deepEqual(ownerOf([{ navn: 'Navn fra CV-en' }], []), { name: 'Navn fra CV-en', role: OWNER.role })
  assert.deepEqual(ownerOf([], [{ tittel: 'Senior frontend-utvikler', arbeidsgiver: 'Fremtind' }]), {
    name: OWNER.name,
    role: 'Senior frontend-utvikler hos Fremtind',
  })
})

test("GitHub: the last year's contributions and merges, and the latest merged pull requests first", () => {
  // As the queries return them: the counts, and the merged pull requests newest first (the query's order and limit).
  const github = githubOf(
    [{ total: 15 }],
    [{ total: 3 }],
    [
      { repo: 'fremtind/jokul', number: 6845, title: 'chore(portal): fjern manuelle klikk-events', closed_at: at('2026-11-18T08:00:00Z') },
      { repo: 'fremtind/jokul', number: 6844, title: 'feat(portal): skru på autocapture i Mixpanel', closed_at: at('2026-11-17T14:27:14Z') },
      { repo: 'not a repo', number: 1, title: 'Uten adresse', closed_at: at('2026-11-20T09:00:00Z') },
      { repo: 'navikt/aksel', number: 1798, title: 'Ikon label og tekstendringer', closed_at: at('2023-02-09T13:29:23Z') },
    ],
  )
  assert.equal(github?.contributions, 15)
  assert.equal(github?.merged, 3)
  assert.deepEqual(
    github?.latest.map((pull) => [pull.href, pull.title, pull.repo, pull.mergedAt]),
    [
      ['https://github.com/fremtind/jokul/pull/6845', 'chore(portal): fjern manuelle klikk-events', 'fremtind/jokul', '2026-11-18T08:00:00.000Z'],
      ['https://github.com/fremtind/jokul/pull/6844', 'feat(portal): skru på autocapture i Mixpanel', 'fremtind/jokul', '2026-11-17T14:27:14.000Z'],
      ['https://github.com/navikt/aksel/pull/1798', 'Ikon label og tekstendringer', 'navikt/aksel', '2023-02-09T13:29:23.000Z'],
    ],
  )
})

test('GitHub with nothing merged and no calendar shows nothing', () => {
  assert.equal(githubOf([{ total: 0 }], [{ total: 0 }], []), null)
})

test('the glossary, in Norwegian alphabetical order, links only to the web', () => {
  assert.deepEqual(
    glossaryOf([
      { id: 'vipps', term: 'Vipps', url: 'https://vipps.no' },
      { id: 'aksel', term: 'Aksel', url: 'https://aksel.nav.no' },
      { id: 'jokul', term: 'Jøkul', url: 'https://jokul.fremtind.no' },
      { id: 'hoyskolen-kristiania', term: 'Høyskolen Kristiania', url: 'https://www.kristiania.no' },
      { id: 'nav', term: 'NAV', url: 'https://www.nav.no' },
      { id: 'skript', term: 'Skript', url: 'javascript:alert(1)' },
    ]).map((term) => [term.term, term.url, term.host]),
    [
      ['Aksel', 'https://aksel.nav.no/', 'aksel.nav.no'],
      ['Høyskolen Kristiania', 'https://www.kristiania.no/', 'kristiania.no'],
      ['Jøkul', 'https://jokul.fremtind.no/', 'jokul.fremtind.no'],
      ['NAV', 'https://www.nav.no/', 'nav.no'],
      ['Vipps', 'https://vipps.no/', 'vipps.no'],
    ],
  )
})

test('the queries are Postgres: $n placeholders, merged as 0/1, counts and the bigint closing time cast', () => {
  for (const sql of Object.values(SQL)) assert.ok(!sql.includes('?'), sql)
  assert.match(SQL.contributions, /day > \$1/u)
  assert.match(SQL.merged, /merged = 1 AND closed_at > \$1/u)
  assert.match(SQL.contributions, /::int AS total/u)
  assert.match(SQL.merged, /COUNT\(\*\)::int AS total/u)
  assert.match(SQL.latestMerged, /closed_at::float8 AS closed_at/u)
  assert.match(SQL.latestMerged, new RegExp(`LIMIT ${LATEST_PULLS}$`, 'u'))
  assert.match(SQL.role, /fra DESC NULLS LAST/u)
})
