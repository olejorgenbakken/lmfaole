// The list `/kilder` is written from: its schedules are the jobs', so the page never names a time the sources are not fetched at.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import type { Schedule } from './next-sync.ts'
import { ACCOUNTS, APP_LABELS, KIND_LABELS, SOURCES } from './sources.ts'

/** The crons of `.github/workflows/jobs-cron.yml`, read as text: the app does not import a job's source. */
const CRONS = [...readFileSync(new URL('../../../../.github/workflows/jobs-cron.yml', import.meta.url), 'utf8').matchAll(/- cron: "([^"]+)"/g)].map(
  (match) => match[1],
)

/** A schedule as the cron that would run it, in the jobs’ own notation. */
function cronOf(schedule: Schedule): string {
  const everyThird = schedule.hours.length === 8 && schedule.hours.every((hour, at) => hour === at * 3)
  return `${schedule.minute} ${everyThird ? '*/3' : schedule.hours.join(',')} * * ${schedule.weekday ?? '*'}`
}

test('every source that is fetched on a schedule is fetched by one of the jobs', () => {
  assert.ok(CRONS.length > 0, 'the jobs’ crons were not found')
  for (const { app, sources } of SOURCES) {
    for (const source of sources) {
      if (source.schedule !== null) assert.ok(CRONS.includes(cronOf(source.schedule)), `${app}: ${source.label} (${cronOf(source.schedule)})`)
    }
  }
})

test('a source with no schedule is only asked when a page is shown, and says so', () => {
  for (const { sources } of SOURCES) {
    for (const source of sources.filter((one) => one.schedule === null)) assert.equal(source.when, 'når en side vises', source.label)
  }
})

test('every app is listed once, each source once in it, with a label for its kind and a link to the service', () => {
  assert.deepEqual(SOURCES.map((entry) => entry.app).toSorted(), Object.keys(APP_LABELS).toSorted())
  for (const { app, sources } of SOURCES) {
    assert.equal(new Set(sources.map((source) => source.label)).size, sources.length, app)
    for (const source of sources) {
      assert.ok(KIND_LABELS[source.kind], source.label)
      assert.equal(new URL(source.href).protocol, 'https:', source.label)
    }
  }
})

test('every account is at a service the page names as a source, and links to its profile there', () => {
  const services = new Set(SOURCES.flatMap((entry) => entry.sources.map((source) => source.label)))
  for (const account of ACCOUNTS) {
    assert.ok(services.has(account.service), account.service)
    assert.equal(new URL(account.href).protocol, 'https:', account.service)
    assert.ok(account.href.includes(account.name), `${account.service}: the link is not to ${account.name}`)
  }
})
