import { expect } from 'e2e'
import { test, mockAllApis, waitForApp, expectNoPageErrors } from './support'

test.describe('Member detail page — Jerry Garcia', () => {
  test.beforeEach(async ({ app, browser, screen }) => {
    await mockAllApis(browser)
    await app.open('/member/jerry-garcia')
    await expect(screen.getByRole('heading', { level: 2 })).toBeVisible({ timeout: 10_000 })
  })

  test('displays member name as h2', async ({ screen }) => {
    await expect(screen.getByRole('heading', { level: 2 })).toContainText('Jerry Garcia')
  })

  test('shows member role', async ({ screen }) => {
    await expect(screen.getByText('Lead guitar · vocals', { exact: false })).toBeVisible()
  })

  test('shows years active', async ({ screen }) => {
    await expect(screen.getByText('1965–1995', { exact: false })).toBeVisible()
  })

  test('shows show count', async ({ screen }) => {
    await expect(screen.getByText('2,328', { exact: false }).first()).toBeVisible()
  })

  test('shows bio text', async ({ screen }) => {
    await expect(screen.getByText(/Jerome John Garcia/)).toBeVisible()
  })

  test('shows "Signature shows" section', async ({ screen }) => {
    await expect(screen.getByText('Signature shows', { exact: false })).toBeVisible()
  })

  test('lists at least one signature show date', async ({ screen }) => {
    await expect(screen.getByText('1977-05-08', { exact: false })).toBeVisible()
  })

  test('shows "Songs debuted in this era" section', async ({ screen }) => {
    await expect(screen.getByText('Songs debuted in this era', { exact: false })).toBeVisible()
  })

  test('debut songs are pill links to song pages', async ({ browser }) => {
    const sugareeLink = browser.locator('a.pill').filter({ hasText: 'Sugaree' }).first()
    await expect(sugareeLink).toBeVisible()
    await expect(sugareeLink).toHaveAttribute('href', /\/song\/Sugaree/)
  })

  test('shows "Signature songs" section', async ({ screen }) => {
    await expect(screen.getByText('Signature songs', { exact: false })).toBeVisible()
  })

  test('shows "Browse shows" section and loads another year', async ({ browser, screen }) => {
    await expect(screen.getByText('Browse shows', { exact: false })).toBeVisible()
    await waitForApp(browser)
    await browser.locator('.pg.right').click()
    // Only the mocked /api/member-shows has this venue name
    await expect(browser.locator('.vault-main').getByText('Buffalo Coliseum', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('year pager buttons are rendered', async ({ screen }) => {
    // Previous/next year navigation
    await expect(screen.getByText('previous year', { exact: false }).or(screen.getByText('start of run', { exact: false }))).toBeVisible({ timeout: 8_000 })
  })

  test('"View era" button links to eras page', async ({ screen }) => {
    const eraBtn = screen.getByRole('link', { name: /View era/ })
    await expect(eraBtn).toBeVisible()
    const href = await eraBtn.getAttribute('href')
    expect(href).toMatch(/\/eras/)
  })

  test('shows breadcrumb navigation', async ({ browser }) => {
    const crumbs = browser.locator('.vault-main .crumbs')
    await expect(crumbs.getByRole('link', { name: /^Band Members$/i })).toHaveAttribute('href', '/artists')
    await expect(crumbs).toContainText(/Jerry Garcia/i)
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})

test.describe('Member detail page — unknown slug', () => {
  test('shows "Member not found" for invalid slug', async ({ app, browser, screen }) => {
    await mockAllApis(browser)
    await app.open('/member/nobody-special')
    await expect(screen.getByText('Member not found', { exact: false })).toBeVisible({ timeout: 8_000 })
  })
})

test.describe('Member detail page — year browsing', () => {
  test('clicking next year in pager updates selected year', async ({ app, browser, screen }) => {
    await mockAllApis(browser)
    await app.open('/member/jerry-garcia')
    await expect(screen.getByText('Browse shows', { exact: false })).toBeVisible({ timeout: 10_000 })

    const nextBtn = browser.locator('.pg.right')
    const currentYear = browser.locator('.current-year .yr')
    const initial = await currentYear.textContent()
    await nextBtn.click()
    const updated = await currentYear.textContent()
    expect(updated).not.toBe(initial)
  })

  test('year strip tabs are visible', async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/member/jerry-garcia')
    await expect(browser.locator('.year-tab').first()).toBeVisible({ timeout: 10_000 })
  })
})
