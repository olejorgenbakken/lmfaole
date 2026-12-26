import { AlertCircle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card } from '@/components/ui/card'
import type { DashboardOverview } from '../types'

export function Dashboard({
  overview,
  overviewMessage,
  onOpenExceptions,
}: {
  overview: DashboardOverview | null
  overviewMessage: string
  onOpenExceptions: () => void
}) {
  return (
    <section aria-label="Oversikt" className="mt-6 flex flex-col gap-6">
      {overviewMessage && (
        <Alert role="status">
          <AlertCircle aria-hidden="true" className="size-5" />
          <div>
            <AlertTitle>Bakgrunnsdata ikke koblet til ennå</AlertTitle>
            <AlertDescription>{overviewMessage}</AlertDescription>
          </div>
        </Alert>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="px-4 py-4 shadow-none">
          <h2 className="text-sm font-semibold">Aktivitet</h2>
          {overview?.recent_activity?.length ? (
            <ul className="mt-3 flex flex-col gap-2 text-sm text-muted-foreground">
              {overview.recent_activity.map((a, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span>{a.label}</span>
                  {a.at && <time className="text-xs">{new Date(a.at).toLocaleDateString('nb-NO')}</time>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Ingen aktivitet rapportert ennå.</p>
          )}
        </Card>
        <Card className="px-4 py-4 shadow-none">
          <h2 className="text-sm font-semibold">Unntak</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {overview?.exceptions ? `${overview.exceptions} unntak venter på en beslutning.` : 'Ingenting krever deg akkurat nå.'}
          </p>
          <a
            href={`${import.meta.env.BASE_URL}unntak`}
            onClick={(e) => {
              e.preventDefault()
              onOpenExceptions()
            }}
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent-soft hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Se unntak
          </a>
        </Card>
      </div>
    </section>
  )
}
