// The shell: session gate, navigation and the three views. State lives in
// hooks/use-inventory.ts; each view is its own screen.
import { useEffect, useState } from 'react'
import { Inbox, LayoutDashboard, LogOut, RefreshCw, Table2 } from 'lucide-react'
import { isSupabaseConfigured, signOut, type AuthSession } from './lib/api'
import { useAuthSession, useOverview, useQueue, useRouting } from './hooks/use-inventory'
import { viewPath, viewTitles, type View } from './lib/review'
import { Brand, CheckingScreen, ConfigureScreen, SignInScreen } from './screens/sign-in'
import { ExceptionsScreen } from './screens/exceptions'
import { TablesScreen } from './screens/tables'
import { Dashboard } from './screens/dashboard'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'

const navItems = [
  ['dashboard', 'Oversikt', LayoutDashboard],
  ['exceptions', 'Unntak', Inbox],
  ['tables', 'Tabeller', Table2],
] as const

function Sidebar({ view, navigate, email }: { view: View; navigate: (view: View) => void; email: string | undefined }) {
  return (
    <aside className="flex min-w-0 flex-col border-b bg-card p-4 md:border-b-0 md:border-r md:px-4 md:py-6">
      <Brand />
      <nav aria-label="Hovedmeny" className="mt-4 flex gap-2 md:mt-0 md:flex-col">
        {navItems.map(([value, label, Icon]) => (
          <a
            key={value}
            aria-current={view === value ? 'page' : undefined}
            href={viewPath(value)}
            onClick={(event) => {
              event.preventDefault()
              navigate(value)
            }}
            className={cn(
              'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md px-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring md:flex-none md:justify-start md:gap-2.5 md:px-3',
              view === value ? 'bg-accent-soft text-accent-text' : 'text-muted-foreground hover:bg-card',
            )}
          >
            <Icon aria-hidden="true" className="size-4" /> {label}
          </a>
        ))}
      </nav>
      <div className="mt-auto hidden md:block">
        <Separator className="mb-4" />
        <span className="mb-2 block break-all px-1 text-xs text-muted-foreground">{email}</span>
        <Button variant="ghost" size="sm" onClick={() => void signOut()}>
          <LogOut aria-hidden="true" className="size-4" /> Logg ut
        </Button>
      </div>
    </aside>
  )
}

interface HeaderProps {
  view: View
  loading: boolean
  onRefresh: () => void
}
function Header({ view, loading, onRefresh }: HeaderProps) {
  const label = view === 'tables' ? 'Oppdater tabeller' : 'Oppdater køen'
  return (
    <header className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-title font-semibold">{viewTitles[view]}</h1>
      </div>
      <Button variant="outline" size="icon" aria-label={label} title={label} onClick={onRefresh} disabled={view !== 'tables' && loading}>
        <RefreshCw aria-hidden="true" className={cn('size-4', loading && 'animate-spin')} />
      </Button>
    </header>
  )
}

function Shell({ session, error, setError }: { session: AuthSession; error: string; setError: (message: string) => void }) {
  const [tablesRefresh, setTablesRefresh] = useState(0)
  const { view, navigate } = useRouting()
  const queue = useQueue(session, view)
  const { restoreFromUrl } = queue
  useEffect(() => {
    const onPop = () => restoreFromUrl(new URLSearchParams(window.location.search))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [restoreFromUrl])
  const { overview, overviewMessage } = useOverview(session)

  function refresh() {
    if (view === 'tables') {
      setTablesRefresh((value) => value + 1)
    } else {
      void queue.loadQueue()
    }
  }

  return (
    <div className="app-shell">
      <Sidebar view={view} navigate={navigate} email={session.user.email} />
      <main className="content-column">
        <Header view={view} loading={queue.loading} onRefresh={refresh} />
        <ViewBody
          view={view}
          navigate={navigate}
          queue={queue}
          overview={overview}
          overviewMessage={overviewMessage}
          tablesRefresh={tablesRefresh}
          error={error}
          setError={setError}
        />
      </main>
    </div>
  )
}

interface ViewBodyProps {
  view: View
  navigate: (view: View) => void
  queue: ReturnType<typeof useQueue>
  overview: ReturnType<typeof useOverview>['overview']
  overviewMessage: string
  tablesRefresh: number
  error: string
  setError: (message: string) => void
}
function ViewBody(props: ViewBodyProps) {
  if (props.view === 'tables') {
    return (
      <div className="mt-6">
        <TablesScreen refreshToken={props.tablesRefresh} />
      </div>
    )
  }
  if (props.view === 'dashboard') {
    return <Dashboard overview={props.overview} overviewMessage={props.overviewMessage} onOpenExceptions={() => props.navigate('exceptions')} />
  }
  const queue = props.queue
  return (
    <ExceptionsScreen
      filter={queue.query.filter}
      search={queue.query.search}
      page={queue.query.page}
      items={queue.items}
      hasMore={queue.hasMore}
      loading={queue.loading}
      apiReady={queue.apiReady}
      apiMessage={queue.apiMessage}
      onQuery={(change) => queue.setQuery((current) => ({ ...current, ...change }))}
      onDecided={queue.loadQueue}
      error={props.error}
      setError={props.setError}
    />
  )
}

export default function App() {
  const { session, checking, error, setError } = useAuthSession()
  if (!isSupabaseConfigured) {
    return <ConfigureScreen />
  }
  if (checking) {
    return <CheckingScreen />
  }
  if (!session) {
    return <SignInScreen error={error} setError={setError} />
  }
  return <Shell session={session} error={error} setError={setError} />
}
