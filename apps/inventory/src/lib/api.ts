import { isSupabaseConfigured, supabase } from './supabase.ts'
import type { AuthSession } from './supabase.ts'
import type { ApprovedType, DashboardActivity, DashboardOverview, InventoryTable, ReviewItem, ReviewStatus } from '../types.ts'

export type { AuthSession } from './supabase.ts'
export type { ReviewItem } from '../types.ts'

// Thin RPC client only. All aggregation, classification, filtering, search,
// sorting and pagination happen in Supabase (see docs/ARCHITECTURE.md).
// The frontend passes user intent as parameters and renders what returns.
// RPC payloads arrive untyped, so they are narrowed from `unknown` into the
// domain types here, at the boundary, instead of asserted at the call site.
export const QUEUE_PAGE_SIZE = 50
export { isSupabaseConfigured }

/** One row of an inventory table, as `table_rows` returns it. */
export type TableRow = Record<string, unknown>

export interface DecideReviewOptions {
  inboxId: string
  decision: ReviewStatus
  kind: ApprovedType
  note: string
}

function getSupabase() {
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }
  return supabase
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNotNull<T>(value: T | null): value is T {
  return value !== null
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' ? value : null
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function parseActivity(value: unknown): DashboardActivity | null {
  if (!isRecord(value) || typeof value.label !== 'string') {
    return null
  }
  return { label: value.label, at: stringOrNull(value.at) }
}

function parseActivities(value: unknown): DashboardActivity[] | null {
  if (!Array.isArray(value)) {
    return null
  }
  return value.map(parseActivity).filter(isNotNull)
}

function parseDashboardOverview(value: unknown): DashboardOverview | null {
  const candidate: unknown = Array.isArray(value) ? value[0] : value
  if (!isRecord(candidate)) {
    return null
  }
  return {
    accounts: numberOrNull(candidate.accounts),
    subscriptions: numberOrNull(candidate.subscriptions),
    games: numberOrNull(candidate.games),
    streaming: numberOrNull(candidate.streaming),
    competitions: numberOrNull(candidate.competitions),
    exceptions: numberOrNull(candidate.exceptions),
    recent_activity: parseActivities(candidate.recent_activity),
  }
}

function parseInventoryTable(value: unknown): InventoryTable | null {
  if (!isRecord(value) || typeof value.table_name !== 'string' || typeof value.row_count !== 'number') {
    return null
  }
  return { table_name: value.table_name, kind: value.kind === 'view' ? 'view' : 'table', row_count: value.row_count }
}

function parseInventoryTables(value: unknown): InventoryTable[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.map(parseInventoryTable).filter(isNotNull)
}

function parseTableRows(value: unknown): TableRow[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.filter(isRecord)
}

export function getAuthSession() {
  return getSupabase().auth.getSession()
}

export function subscribeToAuthState(onSession: (session: AuthSession | null) => void) {
  return getSupabase().auth.onAuthStateChange((_event, session) => onSession(session))
}

export async function requestSignInLink(email: string, redirectTo: string) {
  // BotID (basic) in front of the magic link: /api/verify-bot is a Vercel function in this project. Fail open —
  // a missing/blocked check must never lock the owner out; only an explicit bot verdict stops the request.
  try {
    const { initBotId } = await import('botid/client/core')
    initBotId({ protect: [{ path: '/api/verify-bot', method: 'POST' }] })
    const check = await fetch('/api/verify-bot', { method: 'POST' })
    if (check.status === 403) return { data: null, error: new Error('Bot-sjekken stoppet forespørselen.') }
  } catch {
    // Continue to Supabase.
  }
  return getSupabase().auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
  })
}

export function signInWithProvider(provider: 'google' | 'github', redirectTo: string) {
  return getSupabase().auth.signInWithOAuth({
    provider,
    options: { redirectTo },
  })
}

export function signOut() {
  return getSupabase().auth.signOut()
}

function parseReviewItem(value: unknown): ReviewItem | null {
  if (!isRecord(value) || typeof value.inbox_id !== 'string') {
    return null
  }
  return {
    inbox_id: value.inbox_id,
    sender: stringOrNull(value.sender),
    subject: stringOrNull(value.subject),
    received_at: stringOrNull(value.received_at),
    classification: stringOrNull(value.classification),
    confidence: numberOrNull(value.confidence),
    rationale: stringOrNull(value.rationale),
    decision: parseReviewStatus(value.decision),
    approved_type: parseApprovedType(value.approved_type),
    total_count: numberOrNull(value.total_count),
    has_more: typeof value.has_more === 'boolean' ? value.has_more : null,
  }
}
function parseReviewStatus(value: unknown): ReviewStatus | null {
  if (value === 'pending' || value === 'approved' || value === 'rejected' || value === 'deferred') {
    return value
  }
  return null
}
function parseApprovedType(value: unknown): ApprovedType | null {
  if (value === 'travel' || value === 'ticket' || value === 'subscription') {
    return value
  }
  return null
}

export async function fetchReviewQueue(filter: string, search: string, page: number) {
  const result = await getSupabase().rpc('review_gmail_queue', {
    p_status: filter,
    p_search: search || null,
    p_limit: QUEUE_PAGE_SIZE,
    p_offset: page * QUEUE_PAGE_SIZE,
  })
  const data: unknown = result.data
  const rows = Array.isArray(data) ? data.map(parseReviewItem).filter(isNotNull) : []
  return { data: rows, error: result.error }
}

export async function fetchDashboardOverview() {
  const result = await getSupabase().rpc('dashboard_overview')
  const data: unknown = result.data
  return { overview: parseDashboardOverview(data), error: result.error }
}

export async function decideReview({ inboxId, decision, kind, note }: DecideReviewOptions) {
  return getSupabase().rpc('decide_gmail_review', {
    p_inbox_id: inboxId,
    p_decision: decision,
    p_approved_type: decision === 'approved' ? kind : null,
    p_note: note || null,
  })
}

export async function fetchInventoryTables() {
  const result = await getSupabase().rpc('inventory_tables')
  const data: unknown = result.data
  return { data: parseInventoryTables(data), error: result.error }
}

export async function fetchTableRows(table: string, page: number, search = '') {
  const result = await getSupabase().rpc('table_rows', { p_table: table, p_limit: 50, p_offset: page * 50, p_search: search || null })
  const data: unknown = result.data
  return { data: parseTableRows(data), error: result.error }
}
