import { appConfig } from '@lmfaole/web/config'

// Festivaloversikten på https://lmfaole.party/festivaler/ på Vercel (`vercel.json`). Data synkroniseres fra Supabase før statisk bygg.
export default appConfig({ base: '/festivaler' })
