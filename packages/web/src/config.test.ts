// `appConfig` is what every app's `astro.config.ts` exports, so what it sets is what every app is: the origin, the adapter, no sessions, no Shiki,
// React before an app's own integrations. The options an app may give change only what they name.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { AstroIntegration } from 'astro'

import { appConfig, SITE } from './config.ts'
import { field, list } from './json.ts'

const names = (integrations: unknown): unknown[] => list(integrations).map((integration) => field(integration, 'name'))

test('an app is server-rendered on Vercel at the shared origin, with React and Tailwind, no sessions and no Shiki', () => {
  const config = appConfig({ base: '/cv' })
  assert.equal(SITE, 'https://lmfaole.party')
  assert.equal(config.site, SITE)
  assert.equal(config.base, '/cv')
  assert.equal(config.output, 'server')
  assert.equal(config.adapter?.name, '@astrojs/vercel')
  assert.equal(field(field(config.image, 'service'), 'entrypoint'), 'astro/assets/services/noop')
  assert.equal(config.session, false)
  assert.deepEqual(config.markdown, { syntaxHighlight: false })
  assert.deepEqual(names(config.integrations), ['@astrojs/react'])
  assert.equal(config.vite?.plugins?.length, 1)
})

test('the defaults: no base (the root), every page a directory, no build options', () => {
  const config = appConfig()
  // An absent base, not an empty one: Astro reads `base: ''` as a path of its own.
  assert.ok(!('base' in config))
  assert.ok(!('build' in config))
  assert.equal(config.trailingSlash, 'always')
})

test("an app's own options are passed on, and its integrations come after React", () => {
  const own: AstroIntegration = { name: 'own', hooks: {} }
  const config = appConfig({ base: '/design', trailingSlash: 'never', build: { format: 'file' }, integrations: [own] })
  assert.equal(config.trailingSlash, 'never')
  assert.deepEqual(config.build, { format: 'file' })
  assert.deepEqual(names(config.integrations), ['@astrojs/react', 'own'])
})
