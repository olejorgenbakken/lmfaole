/**
 * Helpers for an app's tests (`node --test`), never for the function: they read files and use `node:sqlite`.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { headersFileRules, SECURITY_HEADERS } from './headers.ts'
import { field, isFields, list, text } from './json.ts'

/** A test that the app's `vercel.json` gives the built files under `source` (`/design/(.*)`) the same security headers as the function's answers. */
export function testVercelHeaders(file: URL, source: string): void {
  test(`the built files (${source}) have the same security headers as the function`, () => {
    const config: unknown = JSON.parse(readFileSync(file, 'utf8'))
    const entry = list(field(config, 'headers')).find((one) => field(one, 'source') === source)
    const headers = Object.fromEntries(
      list(field(entry, 'headers')).flatMap((one) => {
        const key = text(field(one, 'key'))
        const value = text(field(one, 'value'))
        return key === undefined || value === undefined ? [] : [[key, value]]
      }),
    )
    assert.ok(isFields(entry), `vercel.json has a headers entry for ${source}`)
    assert.deepEqual(headers, SECURITY_HEADERS)
  })
}

/** A test that the app's `public/_headers` gives the built files under `pattern` (`/cv/*`) the same security headers as the function's answers (an app not yet moved). */
export function testHeadersFile(file: URL, pattern: string): void {
  test(`the built files (${pattern}) have the same security headers as the function`, () => {
    assert.deepEqual(headersFileRules(readFileSync(file, 'utf8'), pattern), SECURITY_HEADERS)
  })
}

// D1 over SQLite is the Workers' stand-in too; one copy, in @lmfaole/worker. It goes when the last app reads Postgres in its tests.
export { migratedSqlite, sqliteD1 } from '@lmfaole/worker/testing'
