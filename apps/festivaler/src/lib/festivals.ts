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

function isDateStatus(value: unknown): value is Festival['date_status'] {
  return value === 'confirmed' || value === 'reported' || value === 'not_announced'
}

function isTicketStatus(value: unknown): value is Festival['ticket_status'] {
  return (
    value === 'on_sale' ||
    value === 'sold_out' ||
    value === 'coming_soon' ||
    value === 'unknown'
  )
}

function isPriceStatus(value: unknown): value is Festival['price_status'] {
  return (
    value === 'verified' ||
    value === 'reported' ||
    value === 'not_announced' ||
    value === 'unknown' ||
    value === 'free'
  )
}

export function isFestival(value: unknown): value is Festival {
  if (!isRecord(value)) return false

  const validFields = [
    typeof value.slug === 'string',
    typeof value.name === 'string',
    typeof value.description === 'string',
    typeof value.location === 'string',
    typeof value.region === 'string',
    typeof value.setting === 'string',
    isNullableString(value.website_url),
    typeof value.festival_source_url === 'string',
    value.year === 2027,
    isNullableString(value.start_date),
    isNullableString(value.end_date),
    isDateStatus(value.date_status),
    isNullableString(value.ticket_url),
    isTicketStatus(value.ticket_status),
    isNullableNumber(value.price_min_nok),
    isNullableNumber(value.price_max_nok),
    isPriceStatus(value.price_status),
    isNullableString(value.price_note),
    typeof value.edition_source_url === 'string',
    isNullableString(value.price_source_url),
    typeof value.checked_at === 'string',
  ]

  return validFields.every((valid) => valid)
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

function priceValueLabel(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null
  if (min !== null && max !== null) {
    if (min === max) return `${priceFormatter.format(min)} kr`
    return `${priceFormatter.format(min)}–${priceFormatter.format(max)} kr`
  }
  if (min !== null) return `Fra ${priceFormatter.format(min)} kr`
  if (max !== null) return `Opptil ${priceFormatter.format(max)} kr`
  return null
}

export function festivalPriceLabel(festival: Festival): string {
  if (festival.price_status === 'free') return 'Gratis'

  const label = priceValueLabel(festival.price_min_nok, festival.price_max_nok)
  if (label === null) {
    return festival.price_status === 'not_announced' ? 'Ikke publisert' : 'Ikke oppgitt'
  }
  if (festival.price_status === 'reported') return `${label} (rapportert)`

  return label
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
