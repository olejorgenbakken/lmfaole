// Shared vocabulary for the exceptions queue: filters, labels and parsing
// of values that arrive from the URL or a form, where they are plain strings.
import type { ApprovedType } from '../types.ts'

export type Filter = 'pending' | 'approved' | 'rejected' | 'deferred' | 'all'
export type View = 'dashboard' | 'exceptions' | 'tables'

export const kindLabels: Record<ApprovedType, string> = { travel: 'Reise', ticket: 'Billett', subscription: 'Abonnement' }
export const filterLabels: Record<Filter, string> = {
  pending: 'Til vurdering',
  approved: 'Godkjent',
  rejected: 'Avvist',
  deferred: 'Senere',
  all: 'Alle',
}
export const filters: Filter[] = ['pending', 'approved', 'rejected', 'deferred', 'all']
export const viewTitles: Record<View, string> = { dashboard: 'Oversikt', exceptions: 'Unntak', tables: 'Tabeller' }

export function parseFilter(value: string | null): Filter {
  return filters.find((filter) => filter === value) ?? 'pending'
}
export function parseKind(value: string): ApprovedType {
  if (value === 'ticket' || value === 'subscription') {
    return value
  }
  return 'travel'
}
export function viewFromPath(pathname: string): View {
  if (pathname.endsWith('/unntak')) {
    return 'exceptions'
  }
  if (pathname.endsWith('/tabeller')) {
    return 'tables'
  }
  return 'dashboard'
}
export function viewPath(view: View): string {
  if (view === 'exceptions') {
    return `${import.meta.env.BASE_URL}unntak`
  }
  if (view === 'tables') {
    return `${import.meta.env.BASE_URL}tabeller`
  }
  return import.meta.env.BASE_URL
}
