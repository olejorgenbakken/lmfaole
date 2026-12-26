import { secured } from '@lmfaole/web/middleware'

/** Every answer of the function (the 404) gets the security headers; a built page has them from `vercel.json`. */
export const onRequest = secured((_context, next) => next())
