import { test, expect, type Page } from '@playwright/test'

type RowRequests = { count: number }

async function mockTables(page: Page, rowRequests: RowRequests) {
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
  await page.route('**/auth/v1/user**', (r) => r.fulfill({ json: { id: 'u1', email: 'owner@example.invalid', aud: 'authenticated', role: 'authenticated' } }))
  await page.route('**/rest/v1/rpc/dashboard_overview**', (r) => r.fulfill({ json: [{ exceptions: 0, recent_activity: [] }] }))
  await page.route('**/rest/v1/rpc/inventory_tables**', (r) =>
    r.fulfill({
      json: [
        { table_name: 'accounts', kind: 'table', row_count: 387 },
        { table_name: 'games', kind: 'table', row_count: 152 },
      ],
    }),
  )
  await page.route('**/rest/v1/rpc/table_rows**', async (r) => {
    rowRequests.count += 1
    await new Promise((resolve) => {
      setTimeout(resolve, 100)
    })
    if (rowRequests.count === 2) {
      await r.fulfill({ status: 500, json: { message: 'Temporary database error' } })
      return
    }
    await r.fulfill({
      json: [{ service: 'GitHub', username: 'olejorgenbakken', status: 'active', image_url: 'https://example.com/gh.png' }],
    })
  })
}

test('tables overview lists tables and opens rows with a loading state', async ({ page }) => {
  const rowRequests = { count: 0 }
  await mockTables(page, rowRequests)
  await page.goto('tabeller')
  await expect(page.getByRole('heading', { level: 1, name: 'Tabeller' })).toBeVisible()
  await expect(page.getByText('387')).toBeVisible()
  await page.getByRole('button', { name: /Kontoer/ }).click()
  await expect(page.getByRole('status', { name: 'Laster innhold' })).toBeVisible()
  await expect(page.getByText('GitHub')).toBeVisible()

  await page.getByRole('button', { name: 'Oppdater tabeller' }).click()
  await expect(page.getByRole('alert')).toContainText('Kunne ikke hente innhold')
  await page.getByRole('button', { name: 'Prøv igjen' }).click()
  await expect(page.getByText('GitHub')).toBeVisible()
  expect(rowRequests.count).toBe(3)
})
