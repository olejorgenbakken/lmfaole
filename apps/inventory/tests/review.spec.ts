import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'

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

test('login screen is accessible and sends magic link', async ({ page }) => {
  await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1, name: 'Logg inn', exact: true })).toBeVisible()
  await expect(page.locator('h1')).toHaveCount(1)
  const type = await page.evaluate(() => {
    const body = getComputedStyle(document.body)
    const h1Element = document.querySelector('h1')
    if (!h1Element) throw new Error('Missing h1 heading')
    const h1 = getComputedStyle(h1Element)
    return { bodySize: body.fontSize, bodyLeading: body.lineHeight, h1Wrap: h1.textWrap, h1Size: h1.fontSize }
  })
  expect(type).toEqual({ bodySize: '15px', bodyLeading: '22.5px', h1Wrap: 'balance', h1Size: '28px' })
  await expectNoAxeViolations(page)
  await page.getByLabel('E-postadresse').fill('ole@example.no')
  await page.getByRole('button', { name: 'Send innloggingslenke' }).click()
  await expect(page.getByRole('status')).toContainText('Innloggingslenke sendt')
  await expect(page.getByRole('button', { name: 'Fortsett med Google' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Fortsett med GitHub' })).toBeVisible()
})

test('login screen reflows without horizontal overflow on narrow phones', async ({ page }) => {
  for (const width of [320, 360, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1, name: 'Logg inn', exact: true })).toBeVisible()
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }))
    expect(dimensions.content, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport)
    await expectNoAxeViolations(page)
  }
})

test('SSO buttons start Supabase OAuth for google and github', async ({ page }) => {
  const providers: string[] = []
  await page.route('**/auth/v1/authorize**', (route) => {
    providers.push(new URL(route.request().url()).searchParams.get('provider') ?? '')
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<title>oauth</title>' })
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Fortsett med Google' }).click()
  await expect.poll(() => providers).toContain('google')
  await page.goto('./')
  await page.getByRole('button', { name: 'Fortsett med GitHub' }).click()
  await expect.poll(() => providers).toContain('github')
})

function reviewItem(subject: string) {
  return {
    inbox_id: '00000000-0000-4000-8000-000000000001',
    sender: 'fly@example.no',
    subject,
    received_at: '2026-12-20T10:00:00Z',
    classification: 'travel',
    confidence: 0.9,
    rationale: 'Booking',
    decision: null,
    approved_type: null,
  }
}

type ReviewItem = ReturnType<typeof reviewItem>

async function addAuthSession(page: Page) {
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
}

async function mockReviewScreens(page: Page, queueItems: () => ReviewItem[]) {
  await addAuthSession(page)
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
          recent_activity: [{ label: 'Gmail klassifisert', at: '2026-12-24T10:00:00Z' }],
        },
      ],
    }),
  )
  await page.route('**/rest/v1/rpc/review_gmail_queue**', (route) => route.fulfill({ json: queueItems() }))
}

async function mockDecideReview(page: Page, item: ReviewItem, state: { decided: boolean }) {
  await page.route('**/rest/v1/rpc/decide_gmail_review**', (route) => {
    state.decided = true
    return route.fulfill({ json: [{ ...item, decision: 'approved', approved_type: 'travel' }] })
  })
}

async function expectDashboard(page: Page) {
  await expect(page.getByRole('heading', { name: 'Oversikt' })).toBeVisible()
  await expect(page.locator('h1')).toHaveCount(1)
  await expectMinimumTargetSize(page)
  await expect(page.getByRole('heading', { name: 'Aktivitet' })).toBeVisible()
  await expect(page.getByText('Konkurrenter')).toHaveCount(0)
}

async function expectExceptionsAtWidth(page: Page, width: number) {
  await page.setViewportSize({ width, height: 844 })
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(dimensions.content, `exceptions horizontal overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport)
  await expect(page.getByRole('combobox', { name: 'Filtrer køen' })).toBeVisible()
  await expect(page.getByRole('searchbox', { name: 'Søk avsender eller emne' })).toBeVisible()
  await expect(page.locator('[class~="uppercase"]')).toHaveCount(0)
}

async function expectExceptions(page: Page) {
  await page.getByRole('link', { name: 'Se unntak' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Unntak', exact: true })).toBeVisible()
  for (const width of [320, 360, 390]) {
    await expectExceptionsAtWidth(page, width)
  }
  await expectMinimumTargetSize(page)
  await expectNoAxeViolations(page)
}

async function expectSearchFilter(page: Page) {
  await page.getByRole('searchbox', { name: 'Søk avsender eller emne' }).fill('Booking')
  await expect(page).toHaveURL(/\/unntak\?q=Booking/)
  await page.getByRole('searchbox', { name: 'Søk avsender eller emne' }).fill('')
  await expect(page).toHaveURL(/\/unntak$/)
}

async function expectDialogAndApprove(page: Page) {
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: /Bookingbekreftelse/ }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Vurder e-post' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Vurder e-post' })).toBeHidden()
  await page.getByRole('button', { name: /Bookingbekreftelse/ }).click()
  await expect(page.getByRole('dialog', { name: 'Vurder e-post' })).toBeVisible()
  await expectMinimumTargetSize(page)
  await page.getByRole('button', { name: 'Godkjenn' }).click()
  await expect(page.getByText('Ingen treff')).toBeVisible()
}

test('queue flow: filter, open item, approve', async ({ page }) => {
  const item = reviewItem('Bookingbekreftelse')
  const state = { decided: false }
  await mockReviewScreens(page, () => (state.decided ? [] : [item]))
  await mockDecideReview(page, item, state)
  await page.goto('./')
  await expectDashboard(page)
  await expectExceptions(page)
  await expectSearchFilter(page)
  await expectDialogAndApprove(page)
})

async function expectDashboardScreen(page: Page, width: number) {
  await expect(page.getByRole('heading', { name: 'Oversikt' })).toBeVisible()
  await expectNoHorizontalOverflow(page, width)
  await expectMinimumTargetSize(page)
  await expectNoAxeViolations(page)
}

async function expectExceptionsScreen(page: Page, width: number) {
  await page.getByRole('link', { name: 'Unntak', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Unntak', exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Filtrer køen' })).toBeVisible()
  await expect(page.getByRole('searchbox', { name: 'Søk avsender eller emne' })).toBeVisible()
  await expectNoHorizontalOverflow(page, width)
  await expectMinimumTargetSize(page)
  await expectNoAxeViolations(page)
}

async function expectDialogScreen(page: Page, width: number) {
  await page.getByRole('button', { name: /Bookingbekreftelse/ }).click()
  await expect(page.getByRole('dialog', { name: 'Vurder e-post' })).toBeVisible()
  await expectNoHorizontalOverflow(page, width)
  await expectMinimumTargetSize(page)
  await expectNoAxeViolations(page)
  await page.getByRole('button', { name: 'Lukk' }).click()
}

async function expectAllScreensAtWidth(page: Page, width: number) {
  await page.setViewportSize({ width, height: 844 })
  await page.goto('./')
  // Dashboard
  await expectDashboardScreen(page, width)
  // Exceptions list and its filtering/search controls
  await expectExceptionsScreen(page, width)
  // Review dialog
  await expectDialogScreen(page, width)
}

test('all authenticated screens reflow and remain accessible on mobile', async ({ page }) => {
  const item = reviewItem('Bookingbekreftelse med et langt emne som skal brytes riktig på små skjermer')
  await mockReviewScreens(page, () => [item])
  for (const width of [320, 360, 390, 430]) {
    await expectAllScreensAtWidth(page, width)
  }
})

async function expectNoHorizontalOverflow(page: Page, width: number) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(dimensions.content, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport)
}
