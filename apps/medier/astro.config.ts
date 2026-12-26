import { appConfig } from '@lmfaole/web/config'

// Server-rendered on Vercel, at https://lmfaole.party/medier/: the one page reads a month of the stream from Supabase Postgres when it is asked
// for (`src/lib/runtime.ts`), and asks no source itself. The origin is shared with the other apps (`/`, `/jobb/`, `/cv`, `/design/`), so
// everything of the site (its addresses, built files, cookies, service worker) is under the base `/medier/` and nothing outside it. The Vercel
// adapter and the rest of the shared setup are `@lmfaole/web`'s (`appConfig`); `vercel.json` here carries the built files' headers.
export default appConfig({ base: '/medier' })
