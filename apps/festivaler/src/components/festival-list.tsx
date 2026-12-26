import { EmptyState } from '@lmfaole/designsystem/components/empty-state'
import {
  List,
  type ListMeta,
  type ListRow,
  type Status,
} from '@lmfaole/designsystem/components/list'
import { PageHeader } from '@lmfaole/designsystem/components/page-header'
import { PageSection } from '@lmfaole/designsystem/components/page-section'
import { SearchField } from '@lmfaole/designsystem/components/search-field'
import { Text } from '@lmfaole/designsystem/components/text'

import {
  festivalDateLabel,
  festivalPriceLabel,
  matchesFestival,
  type Festival,
} from '../lib/festivals'

const numberFormatter = new Intl.NumberFormat('nb-NO')
const pluralRules = new Intl.PluralRules('nb-NO')

function rowBadge(festival: Festival): ListRow['badge'] {
  if (festival.ticket_status === 'sold_out') {
    return { label: 'Utsolgt', tone: 'muted' }
  }
  if (festival.date_status === 'reported') {
    return { label: 'Dato rapportert', tone: 'muted' }
  }
  if (festival.date_status === 'not_announced') {
    return { label: 'Dato ikke publisert', tone: 'muted' }
  }
  if (festival.ticket_status === 'coming_soon') {
    return { label: 'Billettsalg kommer', tone: 'muted' }
  }
  return undefined
}

function festivalLinks(festival: Festival): ListMeta[] {
  const links: ListMeta[] = []

  if (festival.website_url !== null && festival.website_url !== festival.ticket_url) {
    links.push({
      label: 'Arrangør',
      href: festival.website_url,
      external: true,
    })
  }
  if (festival.ticket_url !== null) {
    links.push({
      label: 'Billetter',
      href: festival.ticket_url,
      external: true,
    })
  }
  if (
    festival.price_status === 'reported' &&
    festival.price_source_url !== null &&
    festival.price_source_url !== festival.ticket_url
  ) {
    links.push({
      label: 'Prisgrunnlag',
      href: festival.price_source_url,
      external: true,
    })
  }

  return links
}

function festivalStatus(festival: Festival): Status[] {
  if (festival.price_note === null) return []
  if (festival.price_status !== 'verified' && festival.price_status !== 'reported') return []

  return [
    {
      text: festival.price_note,
      icon: 'info',
      tone: 'muted',
    },
  ]
}

function festivalRow(festival: Festival): ListRow {
  const meta: ListMeta[] = [
    festivalDateLabel(festival),
    festival.location,
    festival.setting,
    ...festivalLinks(festival),
  ]
  const status = festivalStatus(festival)
  const badge = rowBadge(festival)

  return {
    key: festival.slug,
    title: festival.name,
    meta,
    value: festivalPriceLabel(festival),
    ...(badge === undefined ? {} : { badge }),
    ...(status.length === 0 ? {} : { status }),
  }
}

export default function FestivalList({
  festivals,
  query,
  base,
}: {
  festivals: readonly Festival[]
  query: string
  base: string
}) {
  const filtered = festivals.filter((festival) => matchesFestival(festival, query))
  const rows = filtered.map(festivalRow)
  const count = numberFormatter.format(filtered.length)
  const noun = pluralRules.select(filtered.length) === 'one' ? 'festival' : 'festivaler'

  return (
    <>
      <PageHeader
        title="Festivaler i Norge 2027"
        description="Natur, fjell, skog, fjord, øyer og kyst – samlet i én oversikt."
      />
      <SearchField label="Søk i festivalene" action={base} value={query} />
      <Text role="quiet">{`${count} ${noun}`}</Text>
      <PageSection id="festivaler" title="Festivaler i 2027" icon="calendar">
        {rows.length === 0 ? (
          <EmptyState reason="no-results" what="festivaler" query={query} />
        ) : (
          <List
            label="Festivaler i Norge 2027"
            columns={{ name: 'Festival', value: 'Billettpris' }}
            rows={rows}
          />
        )}
      </PageSection>
      <PageSection id="datoer-og-priser" title="Datoer og priser" icon="info">
        <Text>
          Datoer merket «Dato rapportert» er hentet fra eksterne festivaloversikter og bør bekreftes hos arrangøren.
          Priser merket «rapportert» er ikke kontrollert mot arrangørens egen billettside. Camping, reise og overnatting
          kommer i tillegg med mindre prisnotatet sier noe annet.
        </Text>
        <Text role="note">
          Prisene er oppgitt i norske kroner. Billettpriser kan endres; åpne billettlenken for gjeldende pris og vilkår.
        </Text>
      </PageSection>
    </>
  )
}
