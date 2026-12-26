import { test, expect, type Locator, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'

async function expectNoHorizontalOverflow(page: Page, width: number) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(dimensions.content, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport)
}

async function expectMinimumTargetSize(page: Page) {
  const targets = await page.locator('button:visible, a[href]:visible, input:visible, select:visible, textarea:visible').evaluateAll((elements) =>
    elements.map((element) => {
      const { width, height } = element.getBoundingClientRect()
      return {
        name: element.getAttribute('aria-label') || element.textContent?.trim() || element.tagName,
        width,
        height,
      }
    }),
  )
  for (const target of targets) {
    expect(target.width, `${target.name} target width`).toBeGreaterThanOrEqual(44)
    expect(target.height, `${target.name} target height`).toBeGreaterThanOrEqual(44)
  }
}

type AxePage = ConstructorParameters<typeof AxeBuilder>[0]['page']

// @axe-core/playwright and @playwright/test resolve different playwright-core copies, so their Page types do not
// match even though the runtime object is the same one AxeBuilder drives.
function isAxePage(page: Page): page is Page & AxePage {
  return page !== null
}

async function expectNoAxeViolations(page: Page) {
  if (!isAxePage(page)) throw new Error('Expected a Playwright page')
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations).toEqual([])
}

async function mockExceptionPage(page: Page) {
  const item = {
    inbox_id: '00000000-0000-4000-8000-000000000001',
    sender: 'notifications-from-an-extremely-long-unbroken-domain-name-that-tests-overflow@example.invalid',
    subject: `Bookingbekreftelse ${'x'.repeat(120)}`,
    received_at: '2026-12-20T10:00:00Z',
    classification: 'travel',
    confidence: 0.9,
    rationale: 'Booking',
    decision: null,
    approved_type: null,
  }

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
    route.fulfill({
      json: { id: 'u1', email: 'owner@example.invalid', aud: 'authenticated', role: 'authenticated' },
    }),
  )
  await page.route('**/rest/v1/rpc/dashboard_overview**', (route) =>
    route.fulfill({
      json: [
        {
          accounts: 383,
          subscriptions: 108,
          games: 152,
          streaming: 26,
          competitions: 79,
          exceptions: 1,
          recent_activity: [],
        },
      ],
    }),
  )
  await page.route('**/rest/v1/rpc/review_gmail_queue**', (route) => route.fulfill({ json: [item] }))
}

async function expectNavigationLinks(navigation: Locator) {
  await expect(navigation.getByRole('link', { name: 'Oversikt' })).toHaveAttribute('href', '/')
  await expect(navigation.getByRole('link', { name: 'Unntak' })).toHaveAttribute('href', '/unntak')
}

async function expectFilterControl(page: Page, width: number) {
  if (width >= 1024) {
    await expect(page.getByRole('tablist', { name: 'Filtrer køen' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Filtrer køen' })).toBeHidden()
  } else {
    await expect(page.getByRole('combobox', { name: 'Filtrer køen' })).toBeVisible()
  }
}

async function expectMainWidth(page: Page, width: number) {
  const mainWidth = await page
    .locator('main')
    .last()
    .evaluate((element) => element.getBoundingClientRect().width)
  if (width > 1024) expect(mainWidth, 'primary content width').toBeLessThanOrEqual(960)
}

async function expectExceptionList(page: Page, navigation: Locator, width: number) {
  await page.setViewportSize({ width, height: 844 })
  await navigation.getByRole('link', { name: 'Unntak' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Unntak', exact: true })).toBeVisible()
  await expectFilterControl(page, width)
  await expect(page.getByRole('searchbox', { name: 'Søk avsender eller emne' })).toBeVisible()
  await expectNoHorizontalOverflow(page, width)
  await expectMainWidth(page, width)
  await expectMinimumTargetSize(page)
  await expectNoAxeViolations(page)
}

async function expectReviewDialog(page: Page, width: number) {
  await page.getByRole('button', { name: /Bookingbekreftelse/ }).click()
  await expect(page.getByRole('dialog', { name: 'Vurder e-post' })).toBeVisible()
  await expectNoHorizontalOverflow(page, width)
  await expectMinimumTargetSize(page)
  await expectNoAxeViolations(page)
  await page.getByRole('button', { name: 'Lukk' }).click()
}

async function expectExceptionAtWidth(page: Page, navigation: Locator, width: number) {
  await expectExceptionList(page, navigation, width)
  await expectReviewDialog(page, width)
  await navigation.getByRole('link', { name: 'Oversikt' }).click()
}

async function expectHistoryNavigation(page: Page, navigation: Locator) {
  await navigation.getByRole('link', { name: 'Unntak' }).click()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Oversikt' })).toBeVisible()
  await page.goForward()
  await expect(page.getByRole('heading', { level: 1, name: 'Unntak', exact: true })).toBeVisible()
}

async function expectValidLinks(page: Page) {
  const invalidLinks = await page.locator('a:visible').evaluateAll((links) =>
    links
      .filter((link) => {
        const href = link.getAttribute('href')?.trim()
        return !href || href === '#' || href.toLowerCase().startsWith('javascript:')
      })
      .map((link) => link.textContent?.trim() || link.outerHTML),
  )
  expect(invalidLinks).toEqual([])
  await expect(page.locator('[role="link"]:not(a)')).toHaveCount(0)
}

test('exception page obeys strict mobile, width, target-size and link rules', async ({ page }) => {
  await mockExceptionPage(page)
  await page.goto('./')
  const navigation = page.getByRole('navigation', { name: 'Hovedmeny' })
  await expectNavigationLinks(navigation)
  await expect(page.getByRole('link', { name: 'Se unntak' })).toHaveAttribute('href', '/unntak')
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await expectExceptionAtWidth(page, navigation, width)
  }
  await expectHistoryNavigation(page, navigation)
  await expectValidLinks(page)
})
