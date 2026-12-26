import type { Source } from '@lmfaole/designsystem/components/app-settings'

/**
 * Where the stream comes from, once, at its foot, for `SourcesSettings`: each service a line links out to, with its mark where the design system has one,
 * what the stream has of it, and the credit its terms ask for. Nothing is asked of them when a page is drawn: the activity job copies what they have
 * to Supabase every three hours, and the pictures are the services' own, at their own addresses.
 */
export const SOURCES: readonly Source[] = [
  {
    name: 'ListenBrainz',
    href: 'https://listenbrainz.org',
    description: 'Avspillingene, kopiert hver tredje time. Hver avspilling lenker til sangen på Last.fm.',
  },
  { name: 'Last.fm', brand: 'lastfm', href: 'https://www.last.fm', description: 'Sidene avspillingene lenker til.' },
  { name: 'Cover Art Archive', href: 'https://coverartarchive.org', description: 'Omslagene, etter utgivelsen i MusicBrainz.' },
  { name: 'Trakt', brand: 'trakt', href: 'https://trakt.tv', description: 'Sette filmer og episoder, kopiert hver tredje time.' },
  { name: 'Letterboxd', href: 'https://letterboxd.com', description: 'Filmdagboka, med plakat og karakter, kopiert hver tredje time.' },
  {
    name: 'Steam',
    brand: 'steam',
    href: 'https://store.steampowered.com',
    description: 'Spilløktene, med Steams egne bilder, kopiert hver tredje time.',
    credit: 'Drevet av Steam. Ikke tilknyttet Valve Corporation.',
  },
  {
    name: 'RetroAchievements',
    href: 'https://retroachievements.org',
    description: 'Gamle konsollspill spilt i en emulator, kopiert hver tredje time.',
  },
]
