// The exceptions queue: filter, search, the list, pagination and the
// decision dialog. Decisions go through the decide_gmail_review RPC only.
import { useState } from 'react'
import { AlertCircle, Check, Clock3, Inbox, Mail, Search, X } from 'lucide-react'
import type { ApprovedType, ReviewItem, ReviewStatus } from '../types'
import { decideReview } from '../lib/api'
import { filterLabels, filters, kindLabels, parseFilter, parseKind, type Filter } from '../lib/review'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'

export interface ExceptionsProps {
  filter: Filter
  search: string
  page: number
  items: ReviewItem[]
  hasMore: boolean
  loading: boolean
  apiReady: boolean
  apiMessage: string
  onQuery: (change: { filter?: Filter; search?: string; page?: number }) => void
  onDecided: () => Promise<void>
  error: string
  setError: (message: string) => void
}

function QueueFilters({ props }: { props: ExceptionsProps }) {
  return (
    <section className="flex flex-col gap-3 border-b pb-3 lg:flex-row lg:items-center lg:justify-between">
      <NativeSelect
        className="lg:hidden"
        aria-label="Filtrer køen"
        value={props.filter}
        onChange={(event) => props.onQuery({ filter: parseFilter(event.target.value), page: 0 })}
      >
        {filters.map((value) => (
          <option key={value} value={value}>
            {filterLabels[value]}
          </option>
        ))}
      </NativeSelect>
      <Tabs className="hidden lg:flex" value={props.filter} onValueChange={(value: string) => props.onQuery({ filter: parseFilter(value), page: 0 })}>
        <TabsList aria-label="Filtrer køen">
          {filters.map((value) => (
            <TabsTrigger key={value} value={value}>
              {filterLabels[value]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="relative w-full min-w-0 lg:w-64">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Label className="sr-only" htmlFor="search">
          Søk avsender eller emne
        </Label>
        <Input
          id="search"
          type="search"
          value={props.search}
          onChange={(e) => props.onQuery({ search: e.target.value })}
          placeholder="Søk avsender eller emne"
          className="pl-9"
        />
      </div>
    </section>
  )
}

function QueueSkeleton() {
  return (
    <div role="status" aria-label="Laster køen" className="flex min-h-56 flex-col">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} aria-hidden="true" className="flex min-h-11 items-center gap-3.5 border-b px-3 py-4">
          <span className="size-4.5 shrink-0 rounded bg-muted" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="h-3.5 w-40 max-w-full rounded bg-muted" />
            <span className="h-3.5 w-64 max-w-full rounded bg-muted" />
          </span>
        </div>
      ))}
    </div>
  )
}

function QueueRow({ item, onSelect }: { item: ReviewItem; onSelect: (item: ReviewItem) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="flex min-h-11 w-full items-center gap-3.5 border-b px-3 py-4 text-left transition-colors hover:bg-card focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Mail aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
          <b className="truncate text-sm font-medium">{item.sender || 'Ukjent avsender'}</b>
          <time className="self-start text-xs text-muted-foreground sm:shrink-0">
            {item.received_at ? new Date(item.received_at).toLocaleDateString('nb-NO') : ''}
          </time>
        </span>
        <span className="mt-0.5 block truncate text-sm text-muted-foreground">{item.subject || '(Uten emne)'}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">{item.classification || 'Uklassifisert'}</span>
          {typeof item.confidence === 'number' && <span className="text-xs text-muted-foreground">{Math.round(item.confidence * 100)} % sikkerhet</span>}
        </span>
      </span>
    </button>
  )
}

function QueueBody({ props, onSelect }: { props: ExceptionsProps; onSelect: (item: ReviewItem) => void }) {
  if (!props.apiReady) {
    return (
      <Alert className="mt-6" role="alert">
        <AlertCircle aria-hidden="true" className="size-5 text-destructive-text" />
        <div className="flex flex-col gap-1.5">
          <AlertTitle>Kan ikke hente gjennomgangskøen</AlertTitle>
          <AlertDescription>{props.apiMessage || 'Kobler til gjennomgangskøen …'}</AlertDescription>
          <AlertDescription>
            Kontroller at RPC-ene er tilgjengelige for den innloggede, autoriserte kontoen. Frontend forsøker aldri direkte tilgang til private tabeller.
          </AlertDescription>
        </div>
      </Alert>
    )
  }
  if (props.loading) {
    return (
      <section aria-label="Gjennomgangskø" className="mt-2 min-h-56">
        <QueueSkeleton />
      </section>
    )
  }
  if (props.items.length === 0) {
    return (
      <section aria-label="Gjennomgangskø" className="mt-2 min-h-56">
        <div className="flex min-h-56 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <Inbox aria-hidden="true" className="size-7" />
          <b className="text-foreground">Ingen treff</b>
          <span>Det er ingen elementer i dette filteret.</span>
        </div>
      </section>
    )
  }
  return (
    <section aria-label="Gjennomgangskø" className="mt-2 min-h-56">
      {props.items.map((item) => (
        <QueueRow key={item.inbox_id} item={item} onSelect={onSelect} />
      ))}
    </section>
  )
}

function Detail({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div className="border-b py-3">
      <span className="block text-sm text-muted-foreground">{label}</span>
      <b className="mt-1.5 block break-words text-sm font-medium">{value}</b>
      {note && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{note}</p>}
    </div>
  )
}

function classificationText(item: ReviewItem): string {
  const base = item.classification || 'Uklassifisert'
  if (typeof item.confidence !== 'number') {
    return base
  }
  return `${base} (${Math.round(item.confidence * 100)} % sikkerhet)`
}

interface DecisionProps {
  selected: ReviewItem | null
  kind: ApprovedType
  note: string
  error: string
  onKind: (kind: ApprovedType) => void
  onNote: (note: string) => void
  onClose: () => void
  onDecide: (decision: ReviewStatus) => void
}

function DecisionDialog({ props }: { props: DecisionProps }) {
  const selected = props.selected
  return (
    <Dialog
      open={selected !== null}
      onOpenChange={(open) => {
        if (!open) {
          props.onClose()
        }
      }}
    >
      {selected && (
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Vurder e-post</DialogTitle>
            <DialogDescription className="sr-only">Vurder e-postmetadata og godkjenn, avvis eller utsett.</DialogDescription>
          </DialogHeader>
          <div>
            <Detail label="Avsender" value={selected.sender || 'Ukjent'} />
            <Detail label="Emne" value={selected.subject || '(Uten emne)'} />
            <Detail label="Mottatt" value={selected.received_at ? new Date(selected.received_at).toLocaleString('nb-NO') : 'Ukjent'} />
            <Detail label="Klassifisering" value={classificationText(selected)} note={selected.rationale} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="kind">Type ved godkjenning</Label>
            <NativeSelect id="kind" value={props.kind} onChange={(e) => props.onKind(parseKind(e.target.value))}>
              {Object.entries(kindLabels).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="note">Notat (valgfritt)</Label>
            <Textarea id="note" rows={3} value={props.note} onChange={(e) => props.onNote(e.target.value)} placeholder="Begrunn vurderingen …" />
          </div>
          {props.error && (
            <p className="text-sm text-destructive-text" role="alert">
              {props.error}
            </p>
          )}
          <DialogFooter className="sm:justify-stretch [&>*]:flex-1">
            <Button variant="destructive" onClick={() => props.onDecide('rejected')}>
              <X aria-hidden="true" className="size-4" /> Avvis
            </Button>
            <Button variant="secondary" onClick={() => props.onDecide('deferred')}>
              <Clock3 aria-hidden="true" className="size-4" /> Senere
            </Button>
            <Button onClick={() => props.onDecide('approved')}>
              <Check aria-hidden="true" className="size-4" /> Godkjenn
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}

export function ExceptionsScreen(props: ExceptionsProps) {
  const [selected, setSelected] = useState<ReviewItem | null>(null)
  const [kind, setKind] = useState<ApprovedType>('travel')
  const [note, setNote] = useState('')

  async function decide(decision: ReviewStatus) {
    if (!selected) {
      return
    }
    props.setError('')
    const { error } = await decideReview({ inboxId: selected.inbox_id, decision, kind, note: note.trim() })
    if (error) {
      props.setError(error.message)
      return
    }
    setSelected(null)
    setNote('')
    await props.onDecided()
  }

  return (
    <>
      <section className="my-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2"></div>
        <p className="shrink-0 text-sm text-muted-foreground">Side {props.page + 1}</p>
      </section>
      <QueueFilters props={props} />
      <QueueBody
        props={props}
        onSelect={(item) => {
          setSelected(item)
          setKind(item.approved_type ?? 'travel')
        }}
      />
      {props.apiReady && (
        <nav aria-label="Sider" className="mt-4 flex items-center justify-between">
          <Button variant="outline" disabled={props.page === 0 || props.loading} onClick={() => props.onQuery({ page: props.page - 1 })}>
            Forrige
          </Button>
          <span className="text-xs text-muted-foreground">Side {props.page + 1}</span>
          <Button variant="outline" disabled={!props.hasMore || props.loading} onClick={() => props.onQuery({ page: props.page + 1 })}>
            Neste
          </Button>
        </nav>
      )}
      <DecisionDialog
        props={{
          selected,
          kind,
          note,
          error: props.error,
          onKind: setKind,
          onNote: setNote,
          onClose: () => setSelected(null),
          onDecide: (decision) => void decide(decision),
        }}
      />
    </>
  )
}
