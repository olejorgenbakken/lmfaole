import { createClient } from '@supabase/supabase-js'
import type { Session } from '@supabase/supabase-js'

export type AuthSession = Session

// `import.meta.env` values are untyped (`any` via vite/client), so narrow
// them from `unknown` before they reach the client.
const env: Record<string, unknown> = import.meta.env ?? {}
const rawUrl: unknown = env.VITE_SUPABASE_URL
const rawKey: unknown = env.VITE_SUPABASE_PUBLISHABLE_KEY
const url = typeof rawUrl === 'string' && rawUrl ? rawUrl : null
const key = typeof rawKey === 'string' && rawKey ? rawKey : null

export const isSupabaseConfigured = url !== null && key !== null
export const supabase = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null
