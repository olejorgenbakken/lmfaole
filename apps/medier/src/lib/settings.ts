/**
 * Every setting the site needs, in one list: environment variables of the Vercel project (Production, and Preview where a preview should show
 * data), read from `process.env` on the server. Nothing of it is ever in a file here, and nothing but the beacon's token reaches a page: the
 * Supabase keys are server-side only, never `PUBLIC_`-prefixed, so Astro cannot inline them into a built file.
 *
 * The database connection itself is `@lmfaole/web/db`'s (`readOr` by schema); the two Supabase settings below are the ones that package reads,
 * listed here so this app's whole surface is in one place. If the shared package renames them, this list changes with it.
 */

export interface Setting {
  readonly name: string
  /** `vercel` for an environment variable of the Vercel project: the only kind the site has now. */
  readonly where: 'vercel'
  /** Whether the value may be shown to a visitor (the beacon's token is in every page). */
  readonly public: boolean
  /** What it is and where to get one. */
  readonly about: string
}

export const SETTINGS: readonly Setting[] = [
  {
    name: 'SUPABASE_URL',
    where: 'vercel',
    public: false,
    about: 'the Supabase project’s URL (Project Settings → API); the schemas music, watching and gameplay live there',
  },
  {
    name: 'SUPABASE_SERVICE_ROLE_KEY',
    where: 'vercel',
    public: false,
    about: 'the Supabase service-role key (Project Settings → API): server-side only, it bypasses row-level security, so it is never sent to a browser',
  },
  {
    name: 'CF_BEACON_TOKEN',
    where: 'vercel',
    public: true,
    about: 'the Web Analytics site’s token, public (it is in every page); empty or unset, no beacon',
  },
]

/** A setting's value from the environment, or `''` where it is unset: an unset setting is a site with less, never a crash. */
export const settingValue = (name: string, env: Readonly<Record<string, string | undefined>> = process.env): string => env[name] ?? ''

/** `CF_BEACON_TOKEN`: the Web Analytics site's token, public; empty, no beacon. */
export const beaconToken = (env: Readonly<Record<string, string | undefined>> = process.env): string => settingValue('CF_BEACON_TOKEN', env)
