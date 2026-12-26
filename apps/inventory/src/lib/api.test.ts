import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { QUEUE_PAGE_SIZE, getAuthSession, isSupabaseConfigured } from './api.ts'

describe('api boundary', () => {
  test('queue page size is the server pagination step', () => {
    assert.equal(QUEUE_PAGE_SIZE, 50)
  })
  test('without configuration, calls fail loudly instead of silently', () => {
    assert.equal(isSupabaseConfigured, false)
    assert.throws(() => getAuthSession(), /not configured/)
  })
})
