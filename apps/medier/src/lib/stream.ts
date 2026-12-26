/**
 * The one stream of the site: everything heard, watched and played in a month, as the design system's `Timeline` takes it. The address says which month
 * (`?for=2026-11`, this month by default) and, where it says one, which kind (`?type=musikk|film|tv|spill`); what the schemas have of it (`stored.ts`) becomes one
 * line per play, viewing or session, each linking out to the service it came from: Last.fm, Trakt, Letterboxd, Steam or RetroAchievements. There is no
 * page of our own for anything (a line says all the site says of it), and nothing is asked of a source: a picture is only one the schemas already point to (the
 * Cover Art Archive's cover by the release, Letterboxd's poster, Steam's header by the app id); anything else keeps an empty frame, so every line's words
 * start at the same place. A film in both Trakt's history and Letterboxd's diary on the same day is Letterboxd's line, at Trakt's time. Pure, with a test.
 */

import { dayKey, formatDuration, type TimelineEvent } from '@lmfaole/designsystem/lib/timeline'
import type { IconName } from '@lmfaole/designsystem/lib/icons'

import { type Month, monthAt, monthTitle, nextMonth, parseMonth, previousMonth } from './months.ts'
import type { DiaryEntry, GameSession, Listen, TraktWatch, Window } from './stored.ts'
import { osloMidnight } from './weeks.ts'

export type { TimelineEvent }

/** The kinds the stream can be narrowed to, as they are written in the address. */
export const TYPES = ['musikk', 'film', 'tv', 'spill'] as const
export type MediaType = (typeof TYPES)[number]

/** Each kind: its chip, its icon, and what an empty month of it is called («Ingen filmer ennå») and says. */
export const TYPE_INFO: Readonly<Record<MediaType, { label: string; icon: IconName; what: string; verb: string }>> = {
  musikk: { label: 'Musikk', icon: 'music', what: 'avspillinger', verb: 'hørt' },
  film: { label: 'Film', icon: 'film', what: 'filmer', verb: 'sett' },
  tv: { label: 'TV', icon: 'tv', what: 'episoder', verb: 'sett' },
  spill: { label: 'Spill', icon: 'game', what: 'spilløkter', verb: 'spilt' },
}

/** What a page of the stream shows: one month, of every kind or one. */
export interface StreamView {
  month: Month
  type: MediaType | null
  /** The month is the one it is now: there is no newer one to go to. */
  current: boolean
}

const isType = (value: string): value is MediaType => TYPES.some((type) => type === value)

/** The view an address asks for, or `null` (a 404) for a month that is no month or has not begun, or a kind there is none of. */
export function streamView(params: URLSearchParams, nowMs: number): StreamView | null {
  const now = monthAt(nowMs)
  const asked = params.get('for')
  const month = asked === null ? now : parseMonth(asked)
  const type = params.get('type')
  if (month === null || month.start > now.start || (type !== null && !isType(type))) return null
  return { month, type, current: month.id === now.id }
}

/** The address of a month of the stream, of one kind or every kind; this month's is the base alone. */
export function streamHref(base: string, view: { month: Month | null; type: MediaType | null }, nowMs: number): string {
  const params = new URLSearchParams()
  if (view.month !== null && view.month.id !== monthAt(nowMs).id) params.set('for', view.month.id)
  if (view.type !== null) params.set('type', view.type)
  const query = params.toString()
  return query === '' ? base : `${base}?${query}`
}

/** The month before and after (none after this month), each named, for the foot of the stream. */
export function neighbours(base: string, view: StreamView, nowMs: number): { older: { href: string; label: string }; newer?: { href: string; label: string } } {
  const older = previousMonth(view.month)
  const newer = nextMonth(view.month)
  return {
    older: { href: streamHref(base, { month: older, type: view.type }, nowMs), label: monthTitle(older) },
    ...(view.current ? {} : { newer: { href: streamHref(base, { month: newer, type: view.type }, nowMs), label: monthTitle(newer) } }),
  }
}

/** The month as the queries bind it: its seconds, and its days. */
export const windowOf = (month: Month): Window => ({ start: month.start, end: month.end, first: month.first, next: nextMonth(month).first })

/** Which databases a view needs: none is asked that its kind does not show. */
export const needs = (type: MediaType | null): { music: boolean; watching: boolean; games: boolean } => ({
  music: type === null || type === 'musikk',
  watching: type === null || type === 'film' || type === 'tv',
  games: type === null || type === 'spill',
})

// The addresses out.

const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u
/** The Cover Art Archive's front cover of a MusicBrainz release, 250 wide (a row draws it at 40). */
export const coverOf = (releaseMbid: string | null): string | null =>
  releaseMbid !== null && MBID.test(releaseMbid) ? `https://coverartarchive.org/release/${releaseMbid}/front-250` : null

/** Last.fm's address of a song, as Last.fm writes it (a space is «+»). */
const lastfmPart = (name: string): string => encodeURIComponent(name).replaceAll('%20', '+')
export const lastfmTrackUrl = (artist: string, track: string): string => `https://www.last.fm/music/${lastfmPart(artist)}/_/${lastfmPart(track)}`

const SLUG = /^[a-z0-9-]+$/u
/** Trakt's page of the film, or of the episode; its front page where the entry had no slug. */
export function traktUrl(watch: TraktWatch): string {
  if (watch.slug === null || !SLUG.test(watch.slug)) return 'https://trakt.tv'
  if (watch.kind === 'film') return `https://trakt.tv/movies/${watch.slug}`
  const show = `https://trakt.tv/shows/${watch.slug}`
  return watch.season === null || watch.episode === null ? show : `${show}/seasons/${watch.season}/episodes/${watch.episode}`
}

export const steamStoreUrl = (appId: number): string => `https://store.steampowered.com/app/${appId}/`
/** Steam's own wide header of a game, from its CDN by the app id: nothing is asked for it. */
export const steamHeaderUrl = (appId: number): string => `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`
export const retroGameUrl = (gameId: number): string => `https://retroachievements.org/game/${gameId}`

/** Only an address on the web is followed: a link or a picture in the database that is anything else is none. */
const web = (url: string | null): string | null => (url?.startsWith('https://') === true ? url : null)

// The lines.

const iso = (seconds: number): string => new Date(seconds * 1000).toISOString()

export function listenEvent(listen: Listen): TimelineEvent {
  const href = lastfmTrackUrl(listen.artist, listen.track)
  // A run of one album folds («Vis 9 spor til»); a song with no album runs with its artist's.
  const group = listen.album === null ? `artist:${listen.artist.toLowerCase()}` : `album:${listen.artist.toLowerCase()}/${listen.album.toLowerCase()}`
  return {
    id: `spilt-${listen.at}`,
    at: iso(listen.at),
    kind: 'event',
    icon: 'music',
    summary: 'spilte',
    target: { label: `${listen.track} – ${listen.artist}`, href },
    group,
    groupNoun: 'spor',
    picture: { kind: 'album', src: coverOf(listen.releaseMbid) },
  }
}

/** «S2 E5». */
const episodeCode = (watch: TraktWatch): string => (watch.season === null || watch.episode === null ? watch.title : `S${watch.season} E${watch.episode}`)

export function traktEvent(watch: TraktWatch): TimelineEvent {
  const film = watch.kind === 'film'
  return {
    id: `sett-${watch.id}`,
    at: iso(watch.at),
    kind: 'event',
    icon: film ? 'film' : 'tv',
    summary: 'så',
    target: { label: film ? watch.title : `${watch.show ?? watch.title}, ${episodeCode(watch)}`, href: traktUrl(watch) },
    // A show's episodes in a row fold («Vis 6 episoder til»).
    ...(film ? {} : { group: `show:${(watch.show ?? watch.title).toLowerCase()}`, groupNoun: 'episoder' }),
    picture: { kind: film ? 'film' : 'show', src: null },
  }
}

/** «4,5 av 5»: Letterboxd's stars, as a number is written in Norwegian. */
export const ratingText = (rating: number): string => `${String(rating).replace('.', ',')} av 5`

const NOON = 12 * 3600

/** When a diary entry was watched: when it was logged, where that was the same day in Oslo, else noon of its day. */
export function diaryTime(entry: DiaryEntry): number {
  if (entry.publishedAt > 0 && dayKey(iso(entry.publishedAt)) === entry.day) return entry.publishedAt
  const [year = 0, month = 0, day = 0] = entry.day.split('-').map(Number)
  return osloMidnight(year, month, day) + NOON
}

export function diaryEvent(entry: DiaryEntry, at: number = diaryTime(entry)): TimelineEvent {
  const href = web(entry.link)
  return {
    id: `dagbok-${entry.id}`,
    at: iso(at),
    kind: 'event',
    icon: 'film',
    summary: entry.rewatch ? 'så igjen' : 'så',
    target: { label: entry.title, ...(href === null ? {} : { href }) },
    ...(entry.rating === null ? {} : { badge: ratingText(entry.rating) }),
    picture: { kind: 'film', src: web(entry.poster) },
  }
}

export function sessionEvent(session: GameSession): TimelineEvent {
  const steam = session.source === 'steam'
  const label = session.minutes === null ? session.name : `${session.name} · ${formatDuration(session.minutes * 60_000)}`
  return {
    id: `spilte-${session.source}-${session.gameId}-${session.at}`,
    at: iso(session.at),
    kind: 'event',
    icon: 'game',
    summary: 'spilte',
    target: { label, href: steam ? steamStoreUrl(session.gameId) : retroGameUrl(session.gameId) },
    picture: { kind: 'game', src: steam ? steamHeaderUrl(session.gameId) : null },
  }
}

/**
 * The films of both: a Trakt viewing of a film that Letterboxd's diary has the same day (in Oslo, by TMDB's id) is left out, and the diary's line takes its
 * time, which is the minute it was marked as seen.
 */
export function mergeFilms(
  watches: readonly TraktWatch[],
  diary: readonly DiaryEntry[],
): { watches: TraktWatch[]; diary: { entry: DiaryEntry; at: number }[] } {
  const logged = new Map<string, DiaryEntry>()
  for (const entry of diary) if (entry.tmdbId !== null) logged.set(`${entry.tmdbId}/${entry.day}`, entry)
  const timed = new Map<DiaryEntry, number>()
  const kept = watches.filter((watch) => {
    if (watch.kind !== 'film' || watch.tmdbId === null) return true
    const entry = logged.get(`${watch.tmdbId}/${dayKey(iso(watch.at))}`)
    if (entry === undefined) return true
    timed.set(entry, Math.max(timed.get(entry) ?? 0, watch.at))
    return false
  })
  return { watches: kept, diary: diary.map((entry) => ({ entry, at: timed.get(entry) ?? diaryTime(entry) })) }
}

/** Ids that are unique where two lines share a time (a double scrobble). */
function uniqueIds(events: readonly TimelineEvent[]): TimelineEvent[] {
  const seen = new Map<string, number>()
  return events.map((event) => {
    const count = (seen.get(event.id) ?? 0) + 1
    seen.set(event.id, count)
    return count === 1 ? event : { ...event, id: `${event.id}-${count}` }
  })
}

export interface StreamData {
  listens: readonly Listen[]
  watches: readonly TraktWatch[]
  diary: readonly DiaryEntry[]
  sessions: readonly GameSession[]
}

/** Every line of the view's kind, newest first. */
export function streamEvents(data: StreamData, type: MediaType | null): TimelineEvent[] {
  const films = mergeFilms(data.watches, data.diary)
  const shows = (kind: MediaType) => type === null || type === kind
  const events = [
    ...(shows('musikk') ? data.listens.map((listen) => listenEvent(listen)) : []),
    ...films.watches.filter((watch) => shows(watch.kind === 'film' ? 'film' : 'tv')).map((watch) => traktEvent(watch)),
    ...(shows('film') ? films.diary.map(({ entry, at }) => diaryEvent(entry, at)) : []),
    ...(shows('spill') ? data.sessions.map((session) => sessionEvent(session)) : []),
  ]
  return uniqueIds(events.toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at)))
}
