import mdx from '@astrojs/mdx'
import { appConfig } from '@lmfaole/web/config'

import { catalogue } from './src/integrations/catalogue.ts'

// Designsystem at https://lmfaole.party/design/ on Vercel (`vercel.json`). The origin is shared with the other apps, so everything of the site is
// under the base `/design/`; it has no cookies and no service worker.
// The guides are MDX (`src/content/guides`), the one app that has any: the integration is this app's, not every app's.
// The component pages are drawn from the design system's catalogue and stories, read at build time (`src/integrations/catalogue.ts`).
export default appConfig({ base: '/design', integrations: [mdx(), catalogue()] })
