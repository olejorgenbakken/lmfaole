/**
 * Puts each talk's generic deck and PDF (`content/<slug>/nedlasting/`) in the Supabase Storage bucket `presentasjoner`, under
 * `<slug>/<file>` — the keys the download endpoints ask for (`src/lib/download.ts`). Idempotent: an upload replaces the object of the same
 * key (`x-upsert`), so running it again after `scripts/export.sh`, or to fill a fresh bucket at cutover, is the whole job.
 *
 *   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npm run upload:downloads -- [--dry-run] [<slug>…]
 *
 * The service-role key is read from the environment only, never a file here and never printed. Without it the script says what is missing
 * and stops; creating the bucket itself is a dashboard step (README, «PowerPoint og PDF til nedlasting») — no script here creates paid or
 * account resources. Only files in a talk's own `nedlasting/` are uploaded, and a `.pptx` still goes through `scripts/deck_guard.py` in
 * `export.sh` before it ever lands there: this script uploads what the repository holds, nothing from a path it is given.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { BUCKET } from '../src/lib/storage.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const dry = args.includes('--dry-run')
const only = args.filter((arg) => arg !== '--dry-run')

const supabaseUrl = (process.env['SUPABASE_URL'] ?? '').trim().replace(/\/+$/u, '')
const serviceRoleKey = (process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? '').trim()
if (!dry && (supabaseUrl === '' || serviceRoleKey === '')) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (Supabase dashboard → Project Settings → API). Nothing uploaded.')
  process.exit(2)
}

const TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

interface Upload {
  key: string
  type: string
  path: string
}

/** Every file to upload: a talk's own `nedlasting/`, PDF and PowerPoint only, the talks asked for or all of them. */
function uploads(): Upload[] {
  const found: Upload[] = []
  for (const slug of readdirSync(join(root, 'content')).toSorted()) {
    if (only.length > 0 && !only.includes(slug)) continue
    const from = join(root, 'content', slug, 'nedlasting')
    if (!existsSync(from)) continue
    for (const file of readdirSync(from).toSorted()) {
      const type = TYPES[file.slice(file.lastIndexOf('.'))]
      if (type !== undefined) found.push({ key: `${slug}/${file}`, type, path: join(from, file) })
    }
  }
  return found
}

async function upload({ key, type, path }: Upload): Promise<void> {
  const answer = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': type,
      'x-upsert': 'true',
    },
    body: readFileSync(path),
  })
  if (!answer.ok) {
    console.error(`upload of ${BUCKET}/${key} failed: ${answer.status} ${await answer.text()}`)
    process.exit(1)
  }
  console.info(`uploaded ${BUCKET}/${key}`)
}

const files = uploads()
for (const file of files) {
  if (dry) console.info(`would upload ${BUCKET}/${file.key}`)
  else await upload(file)
}
console.info(dry ? `${files.length} files would be uploaded to ${BUCKET}` : `${files.length} files in ${BUCKET}`)
