import { appConfig } from '@lmfaole/web/config'

// The front page of https://lmfaole.party/ on Vercel: the project that owns the domain at cutover, proxying the sibling apps' paths to their
// own projects (`rewrites` in vercel.json). The origin is shared with them (`/medier/`, `/cv/`, `/jobb/`, `/design/`); this site has no cookies
// and no service worker, so it never touches theirs. `/kilder` is built ahead of time; `/` is drawn when asked (the name and role from the
// `site` schema in Supabase) and kept in a shared cache for a few minutes (`s-maxage`). The app also answers the rest (old addresses, a 404).
export default appConfig({
  // `/kilder` is `kilder.html`, so the address has no trailing slash and no redirect to one.
  build: { format: 'file' },
  trailingSlash: 'never',
})
