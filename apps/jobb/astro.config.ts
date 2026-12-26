import { appConfig } from '@lmfaole/web/config'

// Jobb at https://lmfaole.party/jobb/ on Vercel (its own project; `apps/forside`'s rewrites proxy `/jobb` and `/jobb/*` to it at cutover). The origin is shared with
// the other apps, so everything of the site is under the base `/jobb/`; it has no cookies and no service worker.
export default appConfig({ base: '/jobb' })
