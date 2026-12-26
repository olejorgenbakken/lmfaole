import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { fetchInventoryTables, fetchTableRows } from '../lib/api'
import type { TableRow } from '../lib/api'
import type { InventoryTable } from '../types'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog'
import { tableConfig, fieldLabels } from './table-config'
import type { TableConfig } from './table-config'

type Row = TableRow
const HIDDEN = /^(id|.*_id|created_at|updated_at|external_id|confidence.*|match_.*|sources_used|source_subject|source_date)$/
const MONEY_KEYS = ['price', 'total', 'remaining_amount']

/** The request a fetch answered, and the message it left. Loading and the
 * message are derived by comparing its key with the current request's, so
 * nothing has to be set synchronously when a request starts. */
interface RequestStatus {
  key: string
  message: string
}

interface RowsRequest {
  selected: string | null
  page: number
  rowQuery: string
  refreshToken: number
  retryToken: number
  selectToken: number
}

function hasValue(row: Row, field: string): boolean {
  const value = row[field]
  return value !== null && value !== undefined && Boolean(String(value).trim())
}

function pick(row: Row, fields?: string[]): string | null {
  for (const field of fields ?? []) {
    if (hasValue(row, field)) {
      return String(row[field])
    }
  }
  return null
}

function heuristic(row: Row, names: string[]): string | null {
  return pick(
    row,
    Object.keys(row).filter((key) => names.some((name) => key.includes(name))),
  )
}

function formatMoney(value: unknown, row: Row): string {
  const currency = String(row.currency ?? 'NOK')
  return `${Number(value).toLocaleString('nb-NO')} ${currency === 'NOK' ? 'kr' : currency}`
}

function formatDuration(value: unknown): string {
  const seconds = Math.round(Number(value) / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function formatDate(value: unknown): string | null {
  const date = new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('nb-NO')
}

function formatSpecial(key: string, value: unknown, row: Row): string | null {
  if (MONEY_KEYS.includes(key)) {
    return formatMoney(value, row)
  }
  if (key === 'duration_ms') {
    return formatDuration(value)
  }
  if (/_at$|_date$/.test(key)) {
    return formatDate(value)
  }
  return null
}

function formatValue(key: string, value: unknown, row: Row): string {
  if (value === null || value === undefined) {
    return '–'
  }
  if (typeof value === 'boolean') {
    return value ? 'Ja' : 'Nei'
  }
  const special = formatSpecial(key, value, row)
  if (special !== null) {
    return special
  }
  if (Array.isArray(value)) {
    return value.join(', ')
  }
  return String(value)
}

function subtitleOf(config: TableConfig | undefined, row: Row): string {
  return (config?.subtitle ?? [])
    .map((field) => pick(row, [field]))
    .filter(Boolean)
    .join(' · ')
}

function cardText(table: string, row: Row) {
  const config = tableConfig[table]
  return {
    title: pick(row, config?.title) ?? heuristic(row, ['title', 'name', 'service', 'domain']) ?? 'Uten tittel',
    subtitle: subtitleOf(config, row),
    image: pick(row, config?.image) ?? heuristic(row, ['image', 'cover', 'poster', 'photo', 'picture', 'header']),
    description: pick(row, config?.description) ?? heuristic(row, ['description', 'overview', 'notes']),
  }
}

function cardMeta(table: string, row: Row): string[] {
  const config = tableConfig[table]
  const fields =
    config?.meta ??
    Object.keys(row)
      .filter((field) => !HIDDEN.test(field))
      .slice(0, 3)
  return fields.filter((field) => hasValue(row, field)).slice(0, 4)
}

function CardImage({ image, title }: { image: string | null; title: string }) {
  if (image && /^https?:\/\//.test(image)) {
    return <img src={image} alt="" loading="lazy" className="card-media" />
  }
  return (
    <span aria-hidden="true" className="card-media flex items-center justify-center bg-muted text-2xl font-semibold text-muted-foreground">
      {title.slice(0, 1).toUpperCase()}
    </span>
  )
}

function MetaList({ meta, row }: { meta: string[]; row: Row }) {
  if (meta.length === 0) {
    return null
  }
  return (
    <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {meta.map((field) => (
        <span key={field}>
          {fieldLabels[field] ?? field}: {formatValue(field, row[field], row)}
        </span>
      ))}
    </span>
  )
}

function EntityCard({ table, row, onOpen }: { table: string; row: Row; onOpen: () => void }) {
  const { title, subtitle, image, description } = cardText(table, row)
  const meta = cardMeta(table, row)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-11 flex-col overflow-hidden rounded-lg border bg-card text-left focus-visible:ring-2 focus-visible:ring-ring"
    >
      <CardImage image={image} title={title} />
      <span className="flex flex-col gap-1 p-3">
        <span className="font-medium text-balance">{title}</span>
        {subtitle ? <span className="text-sm text-muted-foreground">{subtitle}</span> : null}
        {description ? <span className="line-clamp-2 text-sm text-pretty text-muted-foreground">{description}</span> : null}
        <MetaList meta={meta} row={row} />
      </span>
    </button>
  )
}

function useInventoryTables(refreshToken: number, retryToken: number) {
  const requestKey = `${refreshToken}:${retryToken}`
  const [tables, setTables] = useState<InventoryTable[]>([])
  const [status, setStatus] = useState<RequestStatus | null>(null)

  useEffect(() => {
    let active = true
    void fetchInventoryTables()
      .then(({ data, error }) => {
        if (!active) {
          return
        }
        if (error) {
          setStatus({ key: requestKey, message: 'Kunne ikke hente tabeller. Prøv å oppdatere.' })
        } else {
          setTables(data)
          setStatus({ key: requestKey, message: '' })
        }
      })
      .catch(() => {
        if (active) {
          setStatus({ key: requestKey, message: 'Kunne ikke hente tabeller. Kontroller tilkoblingen og prøv igjen.' })
        }
      })
    return () => {
      active = false
    }
  }, [requestKey])

  return {
    tables,
    loading: status?.key !== requestKey,
    message: status && status.key === requestKey ? status.message : '',
  }
}

function useTableRows(request: RowsRequest) {
  const { selected, page, rowQuery, refreshToken, retryToken, selectToken } = request
  const requestKey = JSON.stringify([selected, page, rowQuery, refreshToken, retryToken, selectToken])
  const [rows, setRows] = useState<Row[]>([])
  const [status, setStatus] = useState<RequestStatus | null>(null)

  useEffect(() => {
    if (!selected) {
      return
    }
    const url = new URL(window.location.href)
    url.searchParams.set('tabell', selected)
    window.history.replaceState(null, '', url)
  }, [selected])

  useEffect(() => {
    if (!selected) {
      return
    }
    let active = true
    const timer = setTimeout(() => {
      void fetchTableRows(selected, page, rowQuery)
        .then(({ data, error }) => {
          if (!active) {
            return
          }
          if (error) {
            setStatus({ key: requestKey, message: 'Kunne ikke hente innhold. Prøv igjen.' })
          } else {
            setRows(data)
            setStatus({ key: requestKey, message: '' })
          }
        })
        .catch(() => {
          if (active) {
            setStatus({ key: requestKey, message: 'Kunne ikke hente innhold. Kontroller tilkoblingen og prøv igjen.' })
          }
        })
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [selected, page, rowQuery, requestKey])

  return {
    rows,
    loading: selected !== null && status?.key !== requestKey,
    message: status && status.key === requestKey ? status.message : '',
  }
}

interface SearchFieldProps {
  label: string
  placeholder: string
  value: string
  spaced?: boolean
  onChange: (value: string) => void
}

function SearchField({ label, placeholder, value, spaced = false, onChange }: SearchFieldProps) {
  return (
    <div className={spaced ? 'relative mt-3' : 'relative'}>
      <Search aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        className="min-h-11 pl-9"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

interface RowsContentProps {
  loading: boolean
  message: string
  rows: Row[]
  table: string
  onRetry: () => void
  onOpen: (row: Row) => void
}

function RowsContent({ loading, message, rows, table, onRetry, onOpen }: RowsContentProps) {
  if (loading) {
    return (
      <div role="status" aria-label="Laster innhold" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} aria-hidden="true" className="min-h-36 rounded-lg bg-muted" />
        ))}
      </div>
    )
  }
  if (message) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3" role="alert">
        <p>{message}</p>
        <Button variant="outline" className="min-h-11" onClick={onRetry}>
          Prøv igjen
        </Button>
      </div>
    )
  }
  if (rows.length === 0) {
    return <p className="py-6 text-muted-foreground">Ingen treff.</p>
  }
  return (
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {rows.map((row, index) => (
        <EntityCard key={String(row.id ?? index)} table={table} row={row} onOpen={() => onOpen(row)} />
      ))}
    </div>
  )
}

function Pagination({ page, rowCount, onPageChange }: { page: number; rowCount: number; onPageChange: (page: number) => void }) {
  return (
    <nav aria-label="Sider" className="mt-4 flex justify-between">
      <Button variant="outline" className="min-h-11" disabled={page === 0} onClick={() => onPageChange(page - 1)}>
        Forrige
      </Button>
      <span className="self-center text-sm text-muted-foreground">Side {page + 1}</span>
      <Button variant="outline" className="min-h-11" disabled={rowCount < 50} onClick={() => onPageChange(page + 1)}>
        Neste
      </Button>
    </nav>
  )
}

function DetailEntry({ field, value, row }: { field: string; value: unknown; row: Row }) {
  const isLink = /^https?:\/\//.test(String(value)) && !/image|cover|photo|picture/.test(field)
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{fieldLabels[field] ?? field}</dt>
      <dd className="max-w-64 text-right break-words">
        {isLink ? (
          <a className="text-accent-text underline" href={String(value)} target="_blank" rel="noreferrer">
            Åpne lenke
          </a>
        ) : (
          formatValue(field, value, row)
        )}
      </dd>
    </div>
  )
}

function DetailEntries({ detail }: { detail: Row }) {
  const entries = Object.entries(detail).filter(
    ([field, value]) => !HIDDEN.test(field) && value !== null && value !== undefined && Boolean(String(value).trim()),
  )
  return (
    <dl className="grid gap-2 text-sm">
      {entries.map(([field, value]) => (
        <DetailEntry key={field} field={field} value={value} row={detail} />
      ))}
    </dl>
  )
}

function detailTitle(detail: Row | null, table: string, label: string): string {
  if (!detail) {
    return label
  }
  return pick(detail, tableConfig[table]?.title) ?? heuristic(detail, ['title', 'name']) ?? label
}

interface DetailDialogProps {
  detail: Row | null
  table: string
  label: string
  onClose: () => void
}

function DetailDialog({ detail, table, label, onClose }: DetailDialogProps) {
  return (
    <Dialog
      open={detail !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{detailTitle(detail, table, label)}</DialogTitle>
        </DialogHeader>
        {detail ? <DetailEntries detail={detail} /> : null}
      </DialogContent>
    </Dialog>
  )
}

interface TableListContentProps {
  loading: boolean
  message: string
  tables: InventoryTable[]
  onRetry: () => void
  onSelect: (table: string) => void
}

function TableListContent({ loading, message, tables, onRetry, onSelect }: TableListContentProps) {
  if (loading) {
    return (
      <p role="status" className="mt-4 text-muted-foreground">
        Laster tabeller …
      </p>
    )
  }
  if (message) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3" role="alert">
        <p>{message}</p>
        <Button variant="outline" className="min-h-11" onClick={onRetry}>
          Prøv igjen
        </Button>
      </div>
    )
  }
  return (
    <ul className="mt-2 divide-y">
      {tables.map((table) => (
        <li key={table.table_name}>
          <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 py-3 text-left" onClick={() => onSelect(table.table_name)}>
            <span className="font-medium">{tableConfig[table.table_name]?.label ?? table.table_name}</span>
            <span className="text-sm tabular-nums text-muted-foreground">{table.row_count.toLocaleString('nb-NO')}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function TablesScreen({ refreshToken = 0 }: { refreshToken?: number }) {
  const [query, setQuery] = useState('')
  const [rowQuery, setRowQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(() => new URLSearchParams(window.location.search).get('tabell'))
  const [page, setPage] = useState(0)
  const [retryToken, setRetryToken] = useState(0)
  const [selectToken, setSelectToken] = useState(0)
  const [detail, setDetail] = useState<Row | null>(null)
  const tablesState = useInventoryTables(refreshToken, retryToken)
  const rowsState = useTableRows({ selected, page, rowQuery, refreshToken, retryToken, selectToken })
  const visible = useMemo(() => {
    const needle = query.toLowerCase()
    return tablesState.tables.filter(
      (table) => (tableConfig[table.table_name]?.label ?? table.table_name).toLowerCase().includes(needle) || table.table_name.includes(needle),
    )
  }, [tablesState.tables, query])
  const label = selected ? (tableConfig[selected]?.label ?? selected) : ''

  if (selected) {
    return (
      <section aria-label={label}>
        <Button
          variant="ghost"
          className="min-h-11"
          onClick={() => {
            setSelected(null)
            setSelectToken((value) => value + 1)
          }}
        >
          <ArrowLeft aria-hidden="true" /> Alle kategorier
        </Button>
        <h2 className="mt-2 text-lg font-semibold">{label}</h2>
        <SearchField
          spaced
          label={`Søk i ${label}`}
          placeholder={`Søk i ${label.toLowerCase()}`}
          value={rowQuery}
          onChange={(value) => {
            setRowQuery(value)
            setPage(0)
          }}
        />
        <RowsContent
          loading={rowsState.loading}
          message={rowsState.message}
          rows={rowsState.rows}
          table={selected}
          onRetry={() => setRetryToken((value) => value + 1)}
          onOpen={(row) => setDetail(row)}
        />
        <Pagination page={page} rowCount={rowsState.rows.length} onPageChange={setPage} />
        <DetailDialog detail={detail} table={selected} label={label} onClose={() => setDetail(null)} />
      </section>
    )
  }

  return (
    <section aria-label="Tabeller">
      <SearchField label="Søk kategori" placeholder="Søk kategori" value={query} onChange={setQuery} />
      <TableListContent
        loading={tablesState.loading}
        message={tablesState.message}
        tables={visible}
        onRetry={() => setRetryToken((value) => value + 1)}
        onSelect={(table) => {
          setSelected(table)
          setPage(0)
          setRowQuery('')
          setSelectToken((value) => value + 1)
        }}
      />
    </section>
  )
}
