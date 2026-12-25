import { expect } from 'e2e'
import { test, mockAllApis, expectNoPageErrors } from './support'
import { mockVenues } from './mock-data'

test.describe('Venues page', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/venues')
  })

  test('renders the page heading', async ({ screen }) => {
    await expect(screen.getByRole('heading', { name: /Halls/ })).toBeVisible({ timeout: 8_000 })
  })

  test('displays the unique-venues KPI count', async ({ screen }) => {
    await expect(screen.getByText(String(mockVenues.total), { exact: false }).first()).toBeVisible({ timeout: 8_000 })
  })

  test('lists the most-played venue name', async ({ screen }) => {
    await expect(screen.getByText('Winterland Arena', { exact: false }).first()).toBeVisible({ timeout: 8_000 })
  })

  test('shows show count for each venue', async ({ screen }) => {
    await expect(screen.getByText('51', { exact: false }).first()).toBeVisible({ timeout: 8_000 })
  })

  test('filter input narrows the venue list', async ({ browser, screen }) => {
    const input = screen.getByPlaceholder('filter venues…')
    await input.fill('Fillmore')
    await expect(screen.getByText('Fillmore West', { exact: false })).toBeVisible()
    await expect(screen.getByText('Fillmore East', { exact: false }).first()).toBeVisible()
    // Check the table cell specifically — KPI box always shows top venue regardless of filter
    await expect(browser.locator('.tbl-title').filter({ hasText: 'Winterland Arena' })).not.toBeVisible()
  })

  test('clearing filter restores full list', async ({ screen }) => {
    const input = screen.getByPlaceholder('filter venues…')
    await input.fill('Fillmore')
    await screen.getByText('×', { exact: false }).click()
    await expect(screen.getByText('Winterland Arena', { exact: false }).first()).toBeVisible()
  })

  test('clicking a venue opens its page', async ({ browser, screen }) => {
    await screen.getByRole('link', { name: 'Fillmore East' }).click()
    await expect(browser).toHaveURL('/venues/fillmore-east-new-york')
    await expect(browser.locator('.vault-main').getByRole('heading', { name: /Fillmore East/ }).first()).toBeVisible()
  })

  test('shows years active range in the table', async ({ screen }) => {
    await expect(screen.getByText('1967 – 1978', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})
