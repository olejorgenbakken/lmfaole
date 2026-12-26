import assert from 'node:assert/strict'
import { test } from 'node:test'

import { signRequest, signedUrl, storageTarget } from './storage.ts'

const KEY = '2026-frempa/gamle-uu-feil.pdf'
const SIGNED_ENV = { SUPABASE_URL: 'https://prosjekt.supabase.co/', SUPABASE_SERVICE_ROLE_KEY: 'hemmelig' }

test('with the service-role key set, the target is a signed URL to ask Storage for, under the bucket and the key', () => {
  const target = storageTarget(SIGNED_ENV, KEY)
  assert.deepEqual(target, {
    kind: 'signed',
    supabaseUrl: 'https://prosjekt.supabase.co',
    serviceRoleKey: 'hemmelig',
    key: KEY,
    file: 'gamle-uu-feil.pdf',
  })
  assert.ok(target !== null && target.kind === 'signed')
  const request = signRequest(target)
  assert.equal(request.url, `https://prosjekt.supabase.co/storage/v1/object/sign/presentasjoner/${KEY}`)
  assert.equal(request.init.method, 'POST')
  assert.deepEqual(JSON.parse(String(request.init.body)), { expiresIn: 3600 })
})

test('a signed answer becomes an absolute download address; anything else is no address', () => {
  const target = storageTarget(SIGNED_ENV, KEY)
  assert.ok(target !== null && target.kind === 'signed')
  assert.equal(
    signedUrl({ signedURL: `/object/sign/presentasjoner/${KEY}?token=abc` }, target),
    `https://prosjekt.supabase.co/storage/v1/object/sign/presentasjoner/${KEY}?token=abc&download=gamle-uu-feil.pdf`,
  )
  for (const answer of [null, {}, { signedURL: 42 }, { signedURL: 'https://annet.example/x' }, { error: 'not found' }])
    assert.equal(signedUrl(answer, target), null)
})

test('a public bucket base is the fallback, and signed wins where both are set', () => {
  const publicEnv = { PRESENTASJONER_PUBLIC_STORAGE_URL: 'https://prosjekt.supabase.co/storage/v1/object/public/presentasjoner/' }
  assert.deepEqual(storageTarget(publicEnv, KEY), {
    kind: 'public',
    url: `https://prosjekt.supabase.co/storage/v1/object/public/presentasjoner/${KEY}?download=gamle-uu-feil.pdf`,
  })
  assert.equal(storageTarget({ ...SIGNED_ENV, ...publicEnv }, KEY)?.kind, 'signed')
})

test('nothing set, or half of the signed pair, is nowhere: the endpoint answers its 404', () => {
  assert.equal(storageTarget({}, KEY), null)
  assert.equal(storageTarget({ SUPABASE_URL: 'https://prosjekt.supabase.co' }, KEY), null)
  assert.equal(storageTarget({ SUPABASE_SERVICE_ROLE_KEY: 'hemmelig' }, KEY), null)
  assert.equal(storageTarget({ SUPABASE_URL: '  ', SUPABASE_SERVICE_ROLE_KEY: '', PRESENTASJONER_PUBLIC_STORAGE_URL: ' ' }, KEY), null)
})
