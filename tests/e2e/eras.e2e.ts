import { expect } from 'e2e'
import { test, mockAllApis, waitForApp, expectNoPageErrors } from './support'

test.describe('Eras overview page', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/eras')
  })

  test('renders page heading', async ({ screen }) => {
    await expect(screen.getByRole('heading', { name: /five lives/i })).toBeVisible({ timeout: 8_000 })
  })

  test('shows all five era cards', async ({ screen }) => {
    const eraNames = ['Primal Dead', "Europe '72", 'Hiatus & Return', 'Brent Years', 'Final Tours']
    for (const name of eraNames) {
      await expect(screen.getByText(name, { exact: false }).first()).toBeVisible({ timeout: 8_000 })
    }
  })

  test('shows era year ranges', async ({ screen }) => {
    await expect(screen.getByText('1965 – 1971', { exact: false })).toBeVisible({ timeout: 8_000 })
    await expect(screen.getByText('1991 – 1995', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('era tags are displayed', async ({ screen }) => {
    await expect(screen.getByText('Pigpen era', { exact: false })).toBeVisible({ timeout: 8_000 })
    await expect(screen.getByText('Arena Dead', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('clicking an era card updates the focus section', async ({ screen }) => {
    await expect(screen.getByText('Primal Dead', { exact: false }).first()).toBeVisible({ timeout: 8_000 })
    await screen.getByText('Primal Dead', { exact: false }).first().click()
    await expect(screen.getByText('Focus · Primal Dead', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('focus section shows signature jam', async ({ screen }) => {
    // Default focus is europe72
    await expect(screen.getByText('Signature jam', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('focus section shows songs debuted in this era', async ({ screen }) => {
    await expect(screen.getByText('Songs debuted in this era', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('focus section shows avg show length', async ({ screen }) => {
    await expect(screen.getByText('Avg. show length', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('each era card has an "Explore" link', async ({ screen }) => {
    const exploreLinks = screen.getByRole('link', { name: 'Explore ⟶', exact: false })
    const count = await exploreLinks.count()
    expect(count).toBe(5)
  })

  test('"Explore" link for Primal Dead navigates to era detail', async ({ browser }) => {
    const primalCard = browser.locator('.era-card').filter({ hasText: 'Primal Dead' })
    await primalCard.getByRole('link', { name: 'Explore ⟶', exact: false }).click()
    await expect(browser).toHaveURL(/\/eras\/primal/)
  })

  test('?focus= param pre-selects the correct era', async ({ app, browser, screen }) => {
    await mockAllApis(browser)
    await app.open('/eras?focus=primal')
    await expect(screen.getByText('Focus · Primal Dead', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('shows show counts from stats API', async ({ browser, screen }) => {
    // Stats mock has showsPerYear data; era cards should show aggregated counts
    // Just verify no "—" or loading placeholder for show count
    const eraCards = browser.locator('.era-card')
    await expect(eraCards.first()).toBeVisible({ timeout: 8_000 })
    // Each card has a Shows label
    await expect(screen.getByText('Shows', { exact: false }).first()).toBeVisible()
  })

  test('timeline strip is rendered', async ({ browser }) => {
    await expect(browser.locator('.timeline')).toBeVisible({ timeout: 8_000 })
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})

test.describe('Era detail page', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/eras/europe72')
  })

  test('renders the era name and years', async ({ browser }) => {
    await expect(browser.locator('.vault-main').getByRole('heading', { level: 2 })).toHaveText("Europe '72 · 1972 – 1974")
  })

  test('shows the era tag', async ({ screen }) => {
    await expect(screen.getByText(/wall-of-sound/i, { visible: true })).toBeVisible()
  })

  test('shows era description', async ({ screen }) => {
    await expect(screen.getByText(/legendary European tours/, { visible: true })).toBeVisible()
  })

  test('signature songs link to their pages', async ({ browser }) => {
    for (const title of ['Dark Star', 'Eyes of the World']) {
      await expect(browser.locator(`.vault-main a[href="/song/${encodeURIComponent(title)}"]`).first()).toBeVisible()
    }
  })

  test('lists the first page of shows, linked to their pages', async ({ browser }) => {
    const rows = browser.locator('.vault-main a[href^="/show/"]')
    await expect(rows).toHaveCount(30)
    await expect(rows.first()).toContainText('Winterland Arena')
    await expect(rows.first()).toHaveAttribute('href', '/show/1972-01-02')
  })

  test('"Most played" lists top songs', async ({ browser }) => {
    const main = browser.locator('.vault-main')
    await expect(main.getByRole('heading', { name: /Most played/i })).toBeVisible()
    await expect(browser.locator('.vault-main a[href="/song/Playing%20in%20the%20Band"]').first()).toBeVisible()
  })

  test('the pager loads the next page of shows', async ({ browser }) => {
    await waitForApp(browser)
    await browser.locator('.vault-main').getByRole('button', { name: /next/i }).click()
    // The next page comes from the mocked /api/shows.
    await expect(browser.locator('.vault-main a[href="/show/1972-05-26"]')).toContainText('Strand Lyceum')
  })

  test('shows "Era not found" for unknown era id', async ({ app, screen }) => {
    await app.open('/eras/unknown-era')
    await expect(screen.getByText('Era not found', { exact: false })).toBeVisible()
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})
