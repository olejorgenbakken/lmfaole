import { appConfig } from '@lmfaole/web/config'

// The talks at https://lmfaole.party/presentasjoner/ on Vercel. The origin is shared with the other apps (`/`, `/cv/`, `/medier/`, `/jobb/`,
// `/design/`), so everything of the site is under the base `/presentasjoner/`; it has no cookies and no service worker. The pages are built
// from `content/` (prerendered); only a talk's PDF and PowerPoint (redirects to the Supabase Storage bucket `presentasjoner`,
// `src/lib/download.ts`), the HTML file and the 404 are answered by the server. The Vercel adapter is `@lmfaole/web`'s (`appConfig`);
// `vercel.json` here carries the built files' headers.
export default appConfig({
  base: '/presentasjoner',
  // `compile`: the pictures of the prerendered pages are made smaller (WebP, `lib/content.ts`) with sharp when the site is built; nothing at run time.
  imageService: 'compile',
})
