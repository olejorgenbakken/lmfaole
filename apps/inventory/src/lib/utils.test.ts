import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { cn } from './utils.ts'

describe('cn', () => {
  test('joins classes and lets the later Tailwind class win', () => {
    assert.equal(cn('px-2', 'text-sm'), 'px-2 text-sm')
    assert.equal(cn('px-2', 'px-4'), 'px-4')
    assert.equal(cn('px-2', null), 'px-2')
  })
})
