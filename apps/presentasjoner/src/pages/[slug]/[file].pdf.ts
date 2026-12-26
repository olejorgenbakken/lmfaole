// `/presentasjoner/<slug>/<file>.pdf`: a talk's PDF from Supabase Storage, as a download (`src/lib/download.ts`).
import { downloadRoutes } from '../../lib/download'

export const prerender = false

export const { GET, HEAD } = downloadRoutes('pdf')
