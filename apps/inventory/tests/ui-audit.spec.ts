import { test, expect, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'

// Subtraction audit: screenshots + element inventory + clutter budgets for
// every screen/state. Budgets fail CI when decoration grows back.
const budgets = {
  login: { cards: 1, badges: 0, icons: 3, headings: 1, words: 25 },
  dashboard: { cards: 2, badges: 0, icons: 5, headings: 3, words: 30 },
  exceptions: { cards: 0, badges: 0, icons: 8, headings: 1, words: 60 },
} as const

async function inventory(page: Page, name: keyof typeof budgets) {
  const counts = await page.evaluate(() => ({
    cards: document.querySelectorAll('[data-slot="card"]').length,
    badges: document.querySelectorAll('[data-slot="badge"]').length,
    icons: document.querySelectorAll('svg').length,
    headings: document.querySelectorAll('h1,h2,h3').length,
    words: (document.body.innerText.match(/\S+/g) ?? []).length,
  }))
  await mkdir('test-results/ui-audit', { recursive: true })
  await page.screenshot({ path: `test-results/ui-audit/${name}.png`, fullPage: true })
  await writeFile(`test-results/ui-audit/${name}.json`, JSON.stringify(counts, null, 2))
  const budget = budgets[name]
  expect(counts.cards, `${name} cards budget`).toBeLessThanOrEqual(budget.cards)
  expect(counts.badges, `${name} badges budget`).toBeLessThanOrEqual(budget.badges)
  expect(counts.icons, `${name} icons budget`).toBeLessThanOrEqual(budget.icons)
  expect(counts.headings, `${name} headings budget`).toBeLessThanOrEqual(budget.headings)
  expect(counts.words, `${name} words budget`).toBeLessThanOrEqual(budget.words)
  return counts
}

test('ui audit: login, dashboard, exceptions within clutter budgets', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Logg inn' })).toBeVisible()
  await inventory(page, 'login')
  // Forms: every input labelled, email autocomplete present
  const email = page.getByLabel('E-postadresse')
  await expect(email).toHaveAttribute('autocomplete', 'email')

  await page.addInitScript(() => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    localStorage.setItem(
      'sb-example-auth-token',
      JSON.stringify({
        access_token: 'test',
        refresh_token: 'test',
        expires_at: exp,
        expires_in: 3600,
        token_type: 'bearer',
        user: { id: 'u1', email: 'owner@example.invalid', aud: 'authenticated', role: 'authenticated' },
      }),
    )
  })
  await page.route('**/auth/v1/user**', (route) =>
    route.fulfill({ json: { id: 'u1', email: 'owner@example.invalid', aud: 'authenticated', role: 'authenticated' } }),
  )
  await page.route('**/rest/v1/rpc/dashboard_overview**', (route) =>
    route.fulfill({
      json: [{ accounts: 1, subscriptions: 1, games: 1, streaming: 1, competitions: 1, exceptions: 1, recent_activity: [] }],
    }),
  )
  await page.route('**/rest/v1/rpc/review_gmail_queue**', (route) => route.fulfill({ json: [] }))
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Oversikt' })).toBeVisible()
  await inventory(page, 'dashboard')
  await page.goto('unntak')
  await expect(page.getByRole('heading', { level: 1, name: 'Unntak' })).toBeVisible()
  await inventory(page, 'exceptions')
})
