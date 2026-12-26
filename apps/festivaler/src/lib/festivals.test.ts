import assert from 'node:assert/strict'
import test from 'node:test'

import { festivalDateLabel, festivalPriceLabel, matchesFestival, type Festival } from './festivals.ts'

const sample: Festival = {
  slug: 'vinjerock',
  name: 'Vinjerock',
  description: 'Musikk og aktivitetar i fjellheimen.',
  location: 'Eidsbugarden, Vang i Valdres',
  region: 'Innlandet',
  setting: 'Høyfjell ved Jotunheimen',
  website_url: 'https://www.vinjerock.no/',
  festival_source_url: 'https://www.vinjerock.no/',
  year: 2027,
  start_date: '2027-07-22',
  end_date: '2027-07-25',
  date_status: 'confirmed',
  ticket_url: null,
  ticket_status: 'unknown',
  price_min_nok: 3260,
  price_max_nok: 3460,
  price_status: 'verified',
  price_note: 'Ordinært festivalpass 3 460 kr og DNT-medlem 3 260 kr.',
  edition_source_url: 'https://www.vinjerock.no/',
  price_source_url: 'https://www.vinjerock.no/',
  checked_at: '2026-12-26T10:00:00Z',
}

test('formats a festival date range without timezone drift', () => {
  assert.match(festivalDateLabel(sample), /22\. jul/)
  assert.match(festivalDateLabel(sample), /25\. jul/)
})

test('formats a price range in Norwegian kroner', () => {
  assert.equal(festivalPriceLabel(sample).replaceAll(/\s/gu, ''), '3260–3460kr')
})

test('marks reported prices as unverified', () => {
  assert.match(festivalPriceLabel({ ...sample, price_status: 'reported' }), /rapportert/u)
})

test('searches the festival name, location and nature setting', () => {
  assert.equal(matchesFestival(sample, 'jotunheimen'), true)
  assert.equal(matchesFestival(sample, 'Eidsbugarden'), true)
  assert.equal(matchesFestival(sample, 'oslo'), false)
  assert.equal(matchesFestival(sample, ''), true)
})
