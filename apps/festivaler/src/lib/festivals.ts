export interface Festival {
  slug: string
  name: string
  description: string
  location: string
  region: string
  setting: string
  website_url: string | null
  festival_source_url: string
  year: number
  start_date: string | null
  end_date: string | null
  date_status: 'confirmed' | 'reported' | 'not_announced'
  ticket_url: string | null
  ticket_status: 'on_sale' | 'sold_out' | 'coming_soon' | 'unknown'
  price_min_nok: number | null
  price_max_nok: number | null
  price_status: 'verified' | 'reported' | 'not_announced' | 'unknown' | 'free'
  price_note: string | null
  edition_source_url: string
  price_source_url: string | null
  checked_at: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === 'string'
}

function isNullableNumber(value: unknown): boolean {
  return value === null || typeof value === 'number'
}

export function isFestival(value: unknown): value is Festival {
  if (!isRecord(value)) return false

  return (
    typeof value.slug === 'string' &&
    typeof value.name === 'string' &&
    typeof value.description === 'string' &&
    typeof value.location === 'string' &&
    typeof value.region === 'string' &&
    typeof value.setting === 'string' &&
    isNullableString(value.website_url) &&
    typeof value.festival_source_url === 'string' &&
    value.year === 2027 &&
    isNullableString(value.start_date) &&
    isNullableString(value.end_date) &&
    (value.date_status === 'confirmed' ||
      value.date_status === 'reported' ||
      value.date_status === 'not_announced') &&
    isNullableString(value.ticket_url) &&
    (value.ticket_status === 'on_sale' ||
      value.ticket_status === 'sold_out' ||
      value.ticket_status === 'coming_soon' ||
      value.ticket_status === 'unknown') &&
    isNullableNumber(value.price_min_nok) &&
    isNullableNumber(value.price_max_nok) &&
    (value.price_status === 'verified' ||
      value.price_status === 'reported' ||
      value.price_status === 'not_announced' ||
      value.price_status === 'unknown' ||
      value.price_status === 'free') &&
    isNullableString(value.price_note) &&
    typeof value.edition_source_url === 'string' &&
    isNullableString(value.price_source_url) &&
    typeof value.checked_at === 'string'
  )
}

const dateFormatter = new Intl.DateTimeFormat('nb-NO', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

const priceFormatter = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 0 })

function parseDate(value: string): Date {
  return new Date(`${value}T12:00:00Z`)
}

export function festivalDateLabel(festival: Festival): string {
  if (festival.start_date === null || festival.end_date === null) {
    return 'Dato ikke publisert'
  }

  const start = dateFormatter.format(parseDate(festival.start_date))
  if (festival.start_date === festival.end_date) return start

  return `${start}–${dateFormatter.format(parseDate(festival.end_date))}`
}

export function festivalPriceLabel(festival: Festival): string {
  if (festival.price_status === 'free') return 'Gratis'

  const min = festival.price_min_nok
  const max = festival.price_max_nok
  if (min === null && max === null) {
    return festival.price_status === 'not_announced' ? 'Ikke publisert' : 'Ikke oppgitt'
  }

  let label = ''
  if (min !== null && max !== null) {
    label =
      min === max
        ? `${priceFormatter.format(min)} kr`
        : `${priceFormatter.format(min)}–${priceFormatter.format(max)} kr`
  } else if (min !== null) {
    label = `Fra ${priceFormatter.format(min)} kr`
  } else if (max !== null) {
    label = `Opptil ${priceFormatter.format(max)} kr`
  }

  return festival.price_status === 'reported' ? `${label} (rapportert)` : label
}

export function matchesFestival(festival: Festival, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase('nb-NO')
  if (needle === '') return true

  const values = [
    festival.name,
    festival.description,
    festival.location,
    festival.region,
    festival.setting,
    festival.price_note ?? '',
  ]

  return values.some((value) => value.toLocaleLowerCase('nb-NO').includes(needle))
}
