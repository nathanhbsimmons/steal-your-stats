import { expect } from 'e2e'
import { test, mockAllApis, expectNoPageErrors } from './support'
import { mockStats, mockStatsSummary } from './mock-data'

test.describe('Stats page', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/stats')
  })

  test('renders the page heading', async ({ screen }) => {
    await expect(screen.getByText(/big numbers/i)).toBeVisible({ timeout: 8_000 })
  })

  test('displays Total Shows KPI', async ({ screen }) => {
    await expect(screen.getByText(mockStatsSummary.totalShows.toLocaleString(), { exact: false }).first()).toBeVisible({ timeout: 8_000 })
  })

  test('displays Unique Songs KPI', async ({ screen }) => {
    await expect(screen.getByText(String(mockStatsSummary.uniqueSongs), { exact: false }).first()).toBeVisible({ timeout: 8_000 })
  })

  test('shows the all-time leaderboard section heading', async ({ screen }) => {
    await expect(screen.getByText('All-time leaderboard', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('leaderboard lists top songs', async ({ screen }) => {
    await expect(screen.getByText('Playing in the Band', { exact: false }).first()).toBeVisible({ timeout: 8_000 })
    await expect(screen.getByText('Dark Star', { exact: false }).first()).toBeVisible()
  })

  test('clicking a leaderboard song navigates to song page', async ({ browser }) => {
    await browser.locator('.vault-main').getByRole('link', { name: /Playing in the Band/ }).click()
    await expect(browser).toHaveURL(/\/song\/Playing/)
  })

  test('shows the bar chart section', async ({ screen }) => {
    await expect(screen.getByText(/Shows per year/)).toBeVisible({ timeout: 8_000 })
  })

  test('shows the position breakdown donut section', async ({ screen }) => {
    await expect(screen.getByRole('heading', { name: 'Position breakdown', visible: true })).toBeVisible({ timeout: 8_000 })
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })

  test('shows loading skeletons before data arrives', async ({ browser }) => {
    // Slow down stats so the skeleton stays visible after React renders.
    await browser.route('**/api/stats**', async route => {
      await new Promise(r => setTimeout(r, 2000))
      await route.fulfill({ json: mockStats })
    })
    await browser.goto('/stats', { waitUntil: 'domcontentloaded' })
    // Skeleton renders when stats=null; 2s delay keeps it visible for assertion
    await expect(browser.locator('.skeleton-vault').first()).toBeVisible({ timeout: 8_000 })
  })
})
