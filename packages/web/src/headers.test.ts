import assert from 'node:assert/strict'
import { test } from 'node:test'

import { headersFile, headersFileRules, SECURITY_HEADERS, SPEED_INSIGHTS_SECURITY_HEADERS, secure, vercelHeaders } from './headers.ts'

test('a header the answer already has is kept', () => {
  const headers = new Headers({ 'Referrer-Policy': 'no-referrer' })
  secure(headers)
  assert.equal(headers.get('Referrer-Policy'), 'no-referrer')
  assert.equal(headers.get('X-Frame-Options'), 'DENY')
})

test('an app may give its own headers', () => {
  const headers = new Headers()
  secure(headers, { 'X-Frame-Options': 'SAMEORIGIN' })
  assert.deepEqual([...headers], [['x-frame-options', 'SAMEORIGIN']])
})

test('the Speed Insights headers differ only by the vitals origin in connect-src', () => {
  assert.match(SPEED_INSIGHTS_SECURITY_HEADERS['Content-Security-Policy'] ?? '', /connect-src 'self' https:\/\/vitals\.vercel-insights\.com;/)
  const { 'Content-Security-Policy': _speed, ...rest } = SPEED_INSIGHTS_SECURITY_HEADERS
  const { 'Content-Security-Policy': _shared, ...shared } = SECURITY_HEADERS
  assert.deepEqual(rest, shared)
})

test('the vercel.json entry gives its source the security headers, key by key', () => {
  const entry = vercelHeaders('/design/(.*)')
  assert.equal(entry.source, '/design/(.*)')
  assert.deepEqual(Object.fromEntries(entry.headers.map(({ key, value }) => [key, value])), SECURITY_HEADERS)
})

test('a written _headers file is read back as the security headers, for its pattern only', () => {
  const file = headersFile('/app/*', 'Why.')
  assert.ok(file.startsWith('# Why.\n/app/*\n'))
  assert.deepEqual(headersFileRules(file, '/app/*'), SECURITY_HEADERS)
  assert.deepEqual(headersFileRules(`${file}/app/sw.js\n  Cache-Control: no-cache\n`, '/app/sw.js'), { 'Cache-Control': 'no-cache' })
  assert.deepEqual(headersFileRules(file, '/*'), {})
})
