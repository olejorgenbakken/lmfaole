import { appConfig } from '@lmfaole/web/config'

// The CV at https://lmfaole.party/cv/ on Vercel (its own project; `apps/forside`'s rewrites proxy `/cv` and `/cv/*` to it at cutover). The origin is shared
// with the other apps (`/`, `/medier/`, `/jobb/`, `/design/`), so everything of the site is under the base `/cv/`; it has no cookies and no service worker.
// The page and its JSON are drawn when asked, from the `site` schema in Supabase (or the snapshot `src/data/cv.json` while it has no CV), and kept in a shared cache for a few minutes (`s-maxage`).
export default appConfig({ base: '/cv' })
