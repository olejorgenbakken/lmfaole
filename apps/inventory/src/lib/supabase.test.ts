import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { isSupabaseConfigured, supabase } from './supabase.ts'

describe('supabase client', () => {
  test('is unconfigured without Vite env, and no client is made', () => {
    assert.equal(isSupabaseConfigured, false)
    assert.equal(supabase, null)
  })
})
