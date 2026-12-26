export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'deferred'
export type ApprovedType = 'travel' | 'ticket' | 'subscription'
export interface ReviewItem {
  inbox_id: string
  sender: string | null
  subject: string | null
  received_at: string | null
  classification: string | null
  confidence: number | null
  rationale: string | null
  decision: ReviewStatus | null
  approved_type: ApprovedType | null
  total_count?: number | null
  has_more?: boolean | null
}

export interface DashboardActivity {
  label: string
  at?: string | null
}
export interface DashboardOverview {
  accounts: number | null
  subscriptions: number | null
  games: number | null
  streaming: number | null
  competitions: number | null
  exceptions: number | null
  recent_activity: DashboardActivity[] | null
}

export interface InventoryTable {
  table_name: string
  kind: 'table' | 'view'
  row_count: number
}
