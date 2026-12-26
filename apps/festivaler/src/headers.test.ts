import { testVercelHeaders } from '@lmfaole/web/testing'

testVercelHeaders(new URL('../vercel.json', import.meta.url), '/festivaler/(.*)')
