import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { parseFilter, parseKind, viewFromPath } from './review.ts'

describe('parseFilter', () => {
  test('keeps a known filter and falls back to pending', () => {
    assert.equal(parseFilter('approved'), 'approved')
    assert.equal(parseFilter('all'), 'all')
    assert.equal(parseFilter('bogus'), 'pending')
    assert.equal(parseFilter(null), 'pending')
  })
})
describe('parseKind', () => {
  test('keeps ticket and subscription, defaults to travel', () => {
    assert.equal(parseKind('ticket'), 'ticket')
    assert.equal(parseKind('subscription'), 'subscription')
    assert.equal(parseKind('travel'), 'travel')
    assert.equal(parseKind('bogus'), 'travel')
  })
})
describe('viewFromPath', () => {
  test('reads the view from the path ending', () => {
    assert.equal(viewFromPath('/inventory/unntak'), 'exceptions')
    assert.equal(viewFromPath('/inventory/tabeller'), 'tables')
    assert.equal(viewFromPath('/inventory/'), 'dashboard')
  })
})
