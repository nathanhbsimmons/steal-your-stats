import { expect } from 'e2e'
import { test, mockAllApis, expectNoPageErrors } from './support'

test.describe('Artists / Band Members page', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await browser.route('**/api/stats**', r => r.fulfill({ json: {
      showsPerYear: [{ year: 1970, count: 73 }],
      leaderboard: [],
    }}))
    await app.open('/artists')
  })

  test('renders the page heading', async ({ screen }) => {
    await expect(screen.getByRole('heading', { name: /lineup/i })).toBeVisible({ timeout: 8_000 })
  })

  test('displays all six core members', async ({ screen }) => {
    for (const name of ['Jerry Garcia', 'Bob Weir', 'Phil Lesh', 'Bill Kreutzmann', 'Mickey Hart', 'Pigpen']) {
      await expect(screen.getByText(name, { exact: false })).toBeVisible({ timeout: 8_000 })
    }
  })

  test('displays all four passing-through members', async ({ screen }) => {
    for (const name of ['Keith Godchaux', 'Donna Godchaux', 'Brent Mydland', 'Vince Welnick']) {
      await expect(screen.getByText(name, { exact: false })).toBeVisible({ timeout: 8_000 })
    }
  })

  test('each member card shows their role', async ({ screen }) => {
    await expect(screen.getByText('Lead guitar · vocals', { exact: false })).toBeVisible()
    await expect(screen.getByText('Bass · vocals', { exact: false })).toBeVisible()
  })

  test('member cards are square (portrait aspect-ratio is 5/4)', async ({ browser }) => {
    const portrait = browser.locator('.member-card .portrait').first()
    await expect(portrait).toBeVisible()
    const box = await portrait.boundingBox()
    if (box) {
      // aspect-ratio 5/4 means width > height
      expect(box.width).toBeGreaterThan(box.height)
    }
  })

  test('clicking a member card navigates to their detail page', async ({ browser, screen }) => {
    await expect(screen.getByText('Jerry Garcia', { exact: false }).first()).toBeVisible({ timeout: 8_000 })
    // Click the Link wrapping the member card, targeting it by its href
    await browser.locator('a[href="/member/jerry-garcia"]').click()
    await expect(browser).toHaveURL(/\/member\/jerry-garcia/)
  })

  test('shows years active for each member', async ({ screen }) => {
    await expect(screen.getByText('1965 – 1995', { exact: false }).first()).toBeVisible()
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})
