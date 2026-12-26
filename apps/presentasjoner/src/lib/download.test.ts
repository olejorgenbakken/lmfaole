// `download.ts` imports `content.ts` (Vite's globs), which node has not got, so it is not imported here: these tests hold what it sends to
// what is there. Each talk's PDF and PowerPoint link reaches a key (`fileKey`) whose file is in the talk's `nedlasting/`, which is what
// `scripts/upload-downloads.ts` puts in the Supabase Storage bucket under that key, so an uploaded link is never a key without a file.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { type Deck, deckFileName, fileKey, type Talk, talkDownloads } from './deck.ts'

const CONTENT = new URL('../../content/', import.meta.url)
/** A talk's deck, as `content.ts`'s glob reads it: `scripts/check.py` holds the file to `presentasjon.schema.json`, so it is not checked twice. */
const deckOf = (slug: string): Deck => JSON.parse(readFileSync(new URL(`${slug}/presentasjon.json`, CONTENT), 'utf8'))
const TALKS: Talk[] = readdirSync(CONTENT, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? [{ slug: entry.name, deck: deckOf(entry.name) }] : [],
)

test('every talk’s PDF and PowerPoint is a file of its own nedlasting/, under the key its link asks for', () => {
  assert.ok(TALKS.length > 0)
  for (const { slug, deck } of TALKS) {
    for (const format of ['pdf', 'pptx'] as const) {
      const name = deckFileName(deck, format)
      assert.ok(
        talkDownloads(deck, '').some((download) => download.href === name),
        `${slug}: no link to ${name}`,
      )
      const key = fileKey(TALKS, { slug, file: name.slice(0, -format.length - 1) }, format)
      assert.equal(key, `${slug}/${name}`)
      assert.ok(existsSync(new URL(`${slug}/nedlasting/${name}`, CONTENT)), `${slug}: ${name} is not in nedlasting/`)
    }
  }
})
