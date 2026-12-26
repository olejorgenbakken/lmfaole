// State for the inventory shell: session, routing, the exceptions queue and
// the dashboard overview. Each hook owns one concern so the shell only lays out.
import { useCallback, useEffect, useState } from 'react'
import type { DashboardOverview, ReviewItem } from '../types'
import {
  QUEUE_PAGE_SIZE,
  fetchDashboardOverview,
  fetchReviewQueue,
  getAuthSession,
  isSupabaseConfigured,
  subscribeToAuthState,
  type AuthSession,
} from '../lib/api'
import { parseFilter, viewFromPath, viewPath, type Filter, type View } from '../lib/review'

export function useAuthSession() {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [checking, setChecking] = useState(isSupabaseConfigured)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!isSupabaseConfigured) {
      return
    }
    void getAuthSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setError('Kunne ikke kontrollere innloggingsstatus. Prøv å laste siden på nytt.'))
      .finally(() => setChecking(false))
    const { data } = subscribeToAuthState(setSession)
    return () => data.subscription.unsubscribe()
  }, [])
  return { session, checking, error, setError }
}

export function useRouting() {
  const [view, setView] = useState<View>(() => viewFromPath(window.location.pathname))
  useEffect(() => {
    const onPop = () => setView(viewFromPath(window.location.pathname))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const navigate = useCallback((next: View) => {
    window.history.pushState(null, '', viewPath(next))
    setView(next)
  }, [])
  return { view, navigate }
}

interface QueueQuery {
  filter: Filter
  search: string
  page: number
}

function initialQuery(): QueueQuery {
  const params = new URLSearchParams(window.location.search)
  return {
    filter: parseFilter(params.get('filter')),
    search: params.get('q') ?? '',
    page: Math.max(0, Number(params.get('side') ?? 1) - 1 || 0),
  }
}

export function useQueue(session: AuthSession | null, view: View) {
  const [query, setQuery] = useState<QueueQuery>(initialQuery)
  const [debouncedSearch, setDebouncedSearch] = useState(query.search)
  const [items, setItems] = useState<ReviewItem[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [apiReady, setApiReady] = useState(false)
  const [apiMessage, setApiMessage] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(query.search.trim())
      setQuery((current) => ({ ...current, page: 0 }))
    }, 300)
    return () => clearTimeout(timer)
  }, [query.search])

  useEffect(() => {
    if (view !== 'exceptions') {
      return
    }
    const params = new URLSearchParams()
    if (query.filter !== 'pending') {
      params.set('filter', query.filter)
    }
    if (debouncedSearch) {
      params.set('q', debouncedSearch)
    }
    if (query.page > 0) {
      params.set('side', String(query.page + 1))
    }
    const text = params.toString()
    window.history.replaceState(null, '', text ? `${import.meta.env.BASE_URL}unntak?${text}` : `${import.meta.env.BASE_URL}unntak`)
  }, [view, query.filter, debouncedSearch, query.page])

  const loadQueue = useCallback(async () => {
    if (!isSupabaseConfigured || !session) {
      return
    }
    setLoading(true)
    try {
      const { data, error } = await fetchReviewQueue(query.filter, debouncedSearch, query.page)
      applyQueueResult(data, error)
    } catch {
      setApiReady(false)
      setApiMessage('Kunne ikke hente gjennomgangskøen. Kontroller tilkoblingen og prøv igjen.')
      setItems([])
    } finally {
      setLoading(false)
    }
    function applyQueueResult(data: ReviewItem[], error: { message: string } | null) {
      if (error) {
        setApiReady(false)
        setApiMessage('Review-API-et er ikke klart. Ingen direkte tilgang til private tabeller blir forsøkt. ' + error.message)
        setItems([])
        return
      }
      const rows = data
      setApiReady(true)
      setApiMessage('')
      setItems(rows)
      setHasMore(rows[0]?.has_more ?? rows.length === QUEUE_PAGE_SIZE)
    }
  }, [query.filter, debouncedSearch, query.page, session])

  useEffect(() => {
    const timer = setTimeout(() => void loadQueue(), 0)
    return () => clearTimeout(timer)
  }, [loadQueue])

  const restoreFromUrl = useCallback((params: URLSearchParams) => {
    setQuery({
      filter: parseFilter(params.get('filter')),
      search: params.get('q') ?? '',
      page: Math.max(0, Number(params.get('side') ?? 1) - 1 || 0),
    })
  }, [])

  return { query, setQuery, items, hasMore, loading, apiReady, apiMessage, loadQueue, restoreFromUrl }
}

export function useOverview(session: AuthSession | null) {
  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [overviewMessage, setOverviewMessage] = useState('')
  useEffect(() => {
    if (!isSupabaseConfigured || !session) {
      return
    }
    void fetchDashboardOverview()
      .then(({ overview: data, error }) => {
        if (error) {
          setOverview(null)
          setOverviewMessage('Oversikts-API-et er ikke aktivert ennå. Bakgrunnsdata vises når dashboard_overview er på plass.')
        } else {
          setOverview(data)
          setOverviewMessage('')
        }
      })
      .catch(() => {
        setOverview(null)
        setOverviewMessage('Kunne ikke hente oversikten. Kontroller tilkoblingen og prøv igjen.')
      })
  }, [session])
  return { overview, overviewMessage }
}
