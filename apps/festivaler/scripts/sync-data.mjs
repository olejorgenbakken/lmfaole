import { writeFile } from 'node:fs/promises'

const SUPABASE_URL = 'https://bmttpdzzpevfohlvyqoa.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_OCQhiKG7MuWkjAPe-TRbOQ_6G5gB73q'

// A publishable key is intended for public clients. RLS on festival_catalogue's underlying tables is the access control.
const endpoint = new URL('/rest/v1/festival_catalogue', SUPABASE_URL)
const columns = [
  'slug',
  'name',
  'description',
  'location',
  'region',
  'setting',
  'website_url',
  'festival_source_url',
  'year',
  'start_date',
  'end_date',
  'date_status',
  'ticket_url',
  'ticket_status',
  'price_min_nok',
  'price_max_nok',
  'price_status',
  'price_note',
  'edition_source_url',
  'price_source_url',
  'checked_at',
]

endpoint.searchParams.set('select', columns.join(','))
endpoint.searchParams.set('year', 'eq.2027')
endpoint.searchParams.set('order', 'start_date.asc.nullslast,name.asc')

const response = await fetch(endpoint, {
  headers: {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
    Accept: 'application/json',
  },
})

if (!response.ok) {
  throw new Error(`Supabase catalogue sync failed with HTTP ${response.status}`)
}

const rows = await response.json()
const isRecord = (value) =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value)

const valid =
  Array.isArray(rows) &&
  rows.length > 0 &&
  rows.every(
    (row) =>
      isRecord(row) &&
      typeof row.slug === 'string' &&
      typeof row.name === 'string' &&
      row.year === 2027 &&
      typeof row.date_status === 'string' &&
      typeof row.price_status === 'string',
  )

if (!valid) {
  throw new Error('Supabase returned an empty or invalid festival catalogue')
}

await writeFile(
  new URL('../src/data/festivals.json', import.meta.url),
  `${JSON.stringify(rows, null, 2)}\n`,
  'utf8',
)

process.stdout.write(`Synkroniserte ${rows.length} festivaler fra Supabase.\n`)
