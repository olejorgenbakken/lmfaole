/**
 * The rows of `/jobb/` for the design system's `Timeline`, and the year the page shows. One row per pull request or issue, at the time it was opened; what
 * became of it (merged, closed, still open) is the row's badge, icon and tone, never a row of its own. Items in the same repository share a group, so a day
 * with many of them folds behind «Vis 4 bidrag til». Pure: the time now is passed in, nothing is read.
 */

import type { IconName } from '@lmfaole/designsystem/lib/icons'
import type { TimelineEvent, TimelineTone } from '@lmfaole/designsystem/lib/timeline'

import type { GithubItem } from './stored.ts'

/**
 * The first year there is anything to show: `GITHUB_FIRST_YEAR` of `workers/catalog`, the year it refreshes from. Written here rather
 * than read, since the app has none of the catalog's variables; «Eldre» stops at it.
 */
export const FIRST_YEAR = 2018

/** What became of an item, in words, symbol and colour; the words say what the colour does, so the tone is never the only cue. */
const LOOK: Readonly<Record<GithubItem['kind'], Readonly<Record<GithubItem['state'], { icon: IconName; tone: TimelineTone; badge: string }>>>> = {
  pr: {
    open: { icon: 'pull-request', tone: 'success', badge: 'Åpen' },
    merged: { icon: 'merge', tone: 'accent', badge: 'Flettet' },
    closed: { icon: 'pull-request-closed', tone: 'neutral', badge: 'Lukket' },
  },
  issue: {
    open: { icon: 'issue', tone: 'success', badge: 'Åpen' },
    // An issue is never merged (`stored.ts`); the same as a closed one, should one ever be.
    merged: { icon: 'closed', tone: 'neutral', badge: 'Lukket' },
    closed: { icon: 'closed', tone: 'neutral', badge: 'Lukket' },
  },
}

const NOUN: Readonly<Record<GithubItem['kind'], string>> = { pr: 'Pull request', issue: 'Issue' }

/** The row of an item: «Pull request i navikt/aksel *Ikon label og tekstendringer* Flettet · for 3 år siden», the title a link out to GitHub. */
export function eventOf(item: GithubItem): TimelineEvent {
  const look = LOOK[item.kind][item.state]
  return {
    id: `github-${item.id}`,
    at: item.openedAt,
    kind: 'event',
    icon: look.icon,
    tone: look.tone,
    summary: `${NOUN[item.kind]} i ${item.repo}`,
    target: { label: item.title, href: item.href },
    badge: look.badge,
    group: `repo:${item.repo}`,
    groupNoun: 'bidrag',
  }
}

export const streamOf = (items: readonly GithubItem[]): TimelineEvent[] => items.map((item) => eventOf(item))

/** A year in Oslo, as the page counts it: from its first midnight up to the next year's. */
export interface YearWindow {
  year: number
  from: Date
  to: Date
}

/** 1 January is always winter time in Oslo (UTC+1), so a year there begins an hour before it does in UTC. */
const OSLO_NEW_YEAR = 3_600_000

const newYear = (year: number): Date => new Date(Date.UTC(year, 0, 1) - OSLO_NEW_YEAR)

/** The year it is in Oslo at `now`. */
export const currentYear = (now: Date): number => new Date(now.getTime() + OSLO_NEW_YEAR).getUTCFullYear()

/** The window of a year. */
export const windowOf = (year: number): YearWindow => ({ year, from: newYear(year), to: newYear(year + 1) })

/**
 * The year the address asks for (`?for=2024`), this year where it asks for none, and none where it asks for something that is not a year the page has
 * (not four digits, before `FIRST_YEAR`, after this year): that address is a 404, never a page of nothing.
 */
export function yearFor(asked: string | null, now: Date): number | null {
  const current = currentYear(now)
  if (asked === null) return current
  if (!/^\d{4}$/u.test(asked)) return null
  const year = Number(asked)
  return year >= FIRST_YEAR && year <= current ? year : null
}

/** The address of a year's page: this year's is the page itself, without a query, so it has one address. */
export const yearHref = (base: string, year: number, now: Date): string => (year === currentYear(now) ? base : `${base}?for=${year}`)

/** The way to the years beside: the newer one (none for this year) and the older one (none for `FIRST_YEAR`). */
export function yearsBeside(year: number, now: Date): { newer: number | null; older: number | null } {
  return { newer: year < currentYear(now) ? year + 1 : null, older: year > FIRST_YEAR ? year - 1 : null }
}
