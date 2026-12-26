import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { beaconToken, SETTINGS, settingValue } from './settings.ts'

test('every setting is a Vercel env var, and only the beacon token may reach a visitor', () => {
  assert.deepEqual(
    SETTINGS.map((setting) => [setting.name, setting.where, setting.public]),
    [
      ['SUPABASE_URL', 'vercel', false],
      ['SUPABASE_SERVICE_ROLE_KEY', 'vercel', false],
      ['CF_BEACON_TOKEN', 'vercel', true],
    ],
  )
  for (const setting of SETTINGS) assert.ok(!setting.name.startsWith('PUBLIC_'), setting.name)
})

test('a setting is read from the environment, and an unset one is empty, never a crash', () => {
  assert.equal(settingValue('CF_BEACON_TOKEN', { CF_BEACON_TOKEN: 'abc' }), 'abc')
  assert.equal(settingValue('CF_BEACON_TOKEN', {}), '')
  assert.equal(beaconToken({ CF_BEACON_TOKEN: 'abc' }), 'abc')
  assert.equal(beaconToken({}), '')
})
