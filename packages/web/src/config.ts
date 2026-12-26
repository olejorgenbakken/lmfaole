/**
 * The Astro config of an app on lmfaole.party: server-rendered on Vercel (pages may still be prerendered), React for the design system's
 * components, Tailwind for its classes, no sessions (there is no login) and no Vercel analytics (nothing is measured that the owner did
 * not ask for). The origin is shared by every app, each under its own `base`; the app's `vercel.json` says the same for its headers.
 */

import react from '@astrojs/react'
import vercel from '@astrojs/vercel'
import tailwindcss from '@tailwindcss/vite'
import type { AstroUserConfig } from 'astro'
import { defineConfig } from 'astro/config'

export const SITE = 'https://lmfaole.party'

export interface AppOptions {
  /** The app's path on the origin (`/cv`); none for the origin's root (forside). */
  base?: string
  /**
   * `compile`: pictures of prerendered pages made smaller with sharp at build time; `passthrough` (the default): none are changed.
   * Neither is Vercel's image optimisation, which would put a second address and a bill between a picture and its reader.
   */
  imageService?: 'passthrough' | 'compile'
  /** `always` by default: every page is a directory. */
  trailingSlash?: 'always' | 'never'
  build?: AstroUserConfig['build']
  /**
   * What this app needs beyond React, after it: `apps/design` writes its guides in MDX (`@astrojs/mdx`). The integration is the app's own
   * dependency, so an app that does not need one does not carry it.
   */
  integrations?: AstroUserConfig['integrations']
}

export function appConfig({ base, imageService = 'passthrough', trailingSlash = 'always', build, integrations = [] }: AppOptions = {}): AstroUserConfig {
  return defineConfig({
    site: SITE,
    ...(base === undefined ? {} : { base }),
    output: 'server',
    // The adapter's image service is off either way; `imageService` above is Astro's own, at build time.
    adapter: vercel({ webAnalytics: { enabled: false }, imageService: false }),
    session: false,
    ...(build === undefined ? {} : { build }),
    trailingSlash,
    // Code in a page is drawn by the design system (`Markdown`, `PROSE`), so Shiki is off: it would otherwise put its own colours
    // inline on every code block, which is the one thing no app may do.
    markdown: { syntaxHighlight: false },
    integrations: [react(), ...integrations],
    vite: { plugins: [tailwindcss()] },
    image: { service: { entrypoint: imageService === 'compile' ? 'astro/assets/services/sharp' : 'astro/assets/services/noop' } },
  })
}
