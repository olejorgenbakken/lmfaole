import { pageCache, secured } from '@lmfaole/web/middleware'
import { cacheablePaths } from '@lmfaole/web/page-cache'

/**
 * Every answer drawn here (the page, the 404) gets the security headers; a built file has them from `vercel.json`. The page is read from Supabase and is the
 * same for every visitor, so it says `s-maxage` and a shared cache keeps it for a few minutes, one copy for each year it is asked for (`?for=2024`); anything else is drawn anew.
 */
export const onRequest = secured(pageCache({ cacheable: cacheablePaths([import.meta.env.BASE_URL]), byQuery: true }))
