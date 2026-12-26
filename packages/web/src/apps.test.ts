// Every app that uses this package (`apps/*` with `@lmfaole/web` among its dependencies) is made the same way: its Astro config
// `appConfig`, its tsconfig this package's, its Astro, React, Tailwind and TypeScript the versions this package is written for, and where
// it runs said one way. A change to one of them that leaves the others behind fails here.
//
// The move to Vercel is app by app, so for now an app says where it runs either way: a `vercel.json` (moved: the Astro framework, the
// security headers for its base, no wrangler and no Cloudflare adapter) or a `wrangler.jsonc` as `conventions.ts` says (not yet moved).
// When the last app has moved, the wrangler half of this test goes with it.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { parseJsonc, wranglerProblems } from './conventions.ts'
import { SECURITY_HEADERS, SPEED_INSIGHTS_SECURITY_HEADERS } from './headers.ts'
import { type Fields, field, isFields, list, text } from './json.ts'

type Kind = 'dependencies' | 'devDependencies'

const APPS = new URL('../../../apps/', import.meta.url)
const OWN: unknown = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

/** A manifest's dependencies of one kind, name to version; none where it has no such field. */
const dependenciesOf = (manifest: unknown, kind: Kind): Fields => {
  const found = field(manifest, kind)
  return isFields(found) ? found : {}
}
const read = (app: string, file: string): string => readFileSync(new URL(`${app}/${file}`, APPS), 'utf8')
const has = (app: string, file: string): boolean => existsSync(new URL(`${app}/${file}`, APPS))
/** Whether the app has moved to Vercel: it has a `vercel.json` and no `wrangler.jsonc`. */
const moved = (app: string): boolean => has(app, 'vercel.json')

const apps = readdirSync(APPS).filter((app) => {
  if (!has(app, 'package.json')) return false
  return '@lmfaole/web' in dependenciesOf(JSON.parse(read(app, 'package.json')), 'dependencies')
})

test('there are apps that use the package', () => {
  assert.ok(apps.length > 0)
})

/** The headers a `vercel.json` gives one source, name to value. */
function vercelHeadersOf(app: string, source: string): Record<string, string> {
  const config: unknown = JSON.parse(read(app, 'vercel.json'))
  const entry = list(field(config, 'headers')).find((one) => field(one, 'source') === source)
  return Object.fromEntries(
    list(field(entry, 'headers')).flatMap((one) => {
      const key = text(field(one, 'key'))
      const value = text(field(one, 'value'))
      return key === undefined || value === undefined ? [] : [[key, value]]
    }),
  )
}

/** The shared headers an app's `vercel.json` must say: the Speed Insights variant where the app reports to it. */
const expectedHeaders = (app: string): Readonly<Record<string, string>> =>
  '@vercel/speed-insights' in dependenciesOf(JSON.parse(read(app, 'package.json')), 'dependencies') ? SPEED_INSIGHTS_SECURITY_HEADERS : SECURITY_HEADERS

for (const app of apps) {
  test(`${app}: where it runs, the Astro config and the tsconfig are the shared ones`, () => {
    const config = read(app, 'astro.config.ts')
    assert.match(config, /export default appConfig\(/, 'astro.config.ts exports appConfig(…)')
    const base = /\bbase: '([^']+)'/.exec(config)?.[1] ?? ''
    assert.equal(field(JSON.parse(read(app, 'tsconfig.json')), 'extends'), '@lmfaole/web/tsconfig.app.json')
    if (moved(app)) {
      assert.ok(!has(app, 'wrangler.jsonc'), 'a moved app has no wrangler.jsonc')
      const vercel: unknown = JSON.parse(read(app, 'vercel.json'))
      assert.equal(field(vercel, 'framework'), 'astro', 'vercel.json: the Astro framework')
      // medier draws covers from the services themselves and keeps the analytics beacon, so its policy is its own
      // (`apps/medier/src/lib/guard.ts`, held to its vercel.json by its own test); every other app takes the shared one,
      // with the Speed Insights origin in `connect-src` where the app reports to it (forside; medier's own policy has it too).
      if (app !== 'medier') assert.deepEqual(vercelHeadersOf(app, `${base}/(.*)`), expectedHeaders(app), 'vercel.json: the security headers for the base')
      // Astro writes the built files without the base, while every address carries it; the rewrite joins them (the root app needs none).
      if (base !== '') {
        const rewrites = list(field(vercel, 'rewrites')).map((one) => [field(one, 'source'), field(one, 'destination')])
        assert.ok(
          rewrites.some(([source, destination]) => source === `${base}/(.*)` && destination === '/$1'),
          'vercel.json: a rewrite from the base to the built files',
        )
      }
    } else {
      const wrangler = parseJsonc(read(app, 'wrangler.jsonc'))
      assert.deepEqual(wranglerProblems(isFields(wrangler) ? wrangler : {}, base), [])
    }
  })
}

/** That an app has each dependency of one kind this package has, at its version. */
function assertSameVersions(app: string, manifest: unknown, kind: Kind): void {
  const own = dependenciesOf(manifest, kind)
  for (const [name, version] of Object.entries(dependenciesOf(OWN, kind))) {
    // The conventions, the test stand-in and the Postgres client come through this package; an app need not name them.
    if (name === '@lmfaole/worker' || name === 'postgres') continue
    // An app not yet moved has no Vercel adapter to name; it goes when the app moves.
    if (name === '@astrojs/vercel' && !moved(app)) continue
    assert.equal(own[name], version, `${app}: ${kind}.${name}`)
  }
}

test('every app has the versions of this package’s dependencies, and the unmoved the same wrangler', () => {
  const wranglers = new Set<unknown>()
  for (const app of apps) {
    const manifest: unknown = JSON.parse(read(app, 'package.json'))
    for (const kind of ['dependencies', 'devDependencies'] as const) assertSameVersions(app, manifest, kind)
    const dependencies = dependenciesOf(manifest, 'dependencies')
    if (moved(app)) {
      assert.ok(!('wrangler' in dependencies), `${app}: no wrangler`)
      assert.ok(!('@astrojs/cloudflare' in dependencies), `${app}: no Cloudflare adapter`)
    } else {
      wranglers.add(dependencies['wrangler'])
    }
  }
  assert.ok(wranglers.size <= 1, `one wrangler: ${[...wranglers].join(', ')}`)
})
