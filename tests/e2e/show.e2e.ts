import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis, waitForApp, expectNoPageErrors } from './support'

// The setlist is rendered on the server from the data in the repository. Only the Archive.org
// lookup happens in the browser, and that is mocked.
const main = (browser: Browser) => browser.locator('.vault-main')

test.describe('Show detail page', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/show/1977-05-08')
  })

  test('displays the formatted date in the heading', async ({ browser }) => {
    await expect(main(browser).getByRole('heading', { level: 2 })).toHaveText('Sunday, May 8, 1977')
  })

  test('shows the venue, city and state', async ({ browser }) => {
    await expect(main(browser).getByText('Barton Hall · Ithaca, New York', { exact: false })).toBeVisible()
  })

  test('shows total song count', async ({ browser }) => {
    await expect(main(browser).getByText('19 songs', { exact: false }).first()).toBeVisible()
  })

  test('shows breadcrumb with year and date', async ({ browser }) => {
    const crumbs = browser.locator('.vault-main .crumbs')
    await expect(crumbs.getByRole('link', { name: '1977' })).toHaveAttribute('href', '/shows/1977')
    await expect(crumbs).toContainText('1977-05-08')
  })

  test('links to the previous and next show', async ({ browser }) => {
    await expect(browser.locator('.vault-main a[href="/show/1977-05-07"]')).toBeVisible()
    await browser.locator('.vault-main a[href="/show/1977-05-09"]').click()
    await expect(browser).toHaveURL('/show/1977-05-09')
  })

  test('renders both sets and the encore', async ({ browser }) => {
    for (const name of [/Set 1/i, /Set 2/i, /Encore/i]) {
      await expect(main(browser).getByRole('heading', { level: 3, name })).toBeVisible()
    }
  })

  test('song titles link to song pages', async ({ browser }) => {
    for (const title of ['Scarlet Begonias', 'Fire on the Mountain', 'Estimated Prophet', 'Morning Dew']) {
      await expect(browser.locator(`.vault-main a[href="/song/${encodeURIComponent(title)}"]`).first()).toBeVisible()
    }
  })

  test('shows provenance note', async ({ browser }) => {
    await expect(main(browser).getByText(/Performance data sourced from/)).toBeVisible()
  })

  test('"Play entire show" queues the recording and plays it', async ({ browser, screen }) => {
    await screen.getByRole('button', { name: /Play entire show/ }).click()
    await expect(browser.locator('button.toggleq')).toContainText('2')
    await expect(browser.locator('.vault-player').getByRole('button', { name: 'Pause' })).toBeVisible()
  })

  test('add-to-queue buttons appear once a recording is found', async ({ browser }) => {
    await expect(browser.locator('.vault-main .add-q').first()).toBeVisible()
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})

test.describe('Show detail page — edge cases', () => {
  test.beforeEach(async ({ browser }) => {
    await mockAllApis(browser)
  })

  test('keeps the setlist when Archive.org has no recording', async ({ app, browser }) => {
    await browser.route('**/api/archive/**', r => r.fulfill({ status: 404, json: {} }))
    await app.open('/show/1977-05-08')
    await waitForApp(browser)
    await expect(main(browser).getByRole('heading', { level: 3, name: /Set 1/i })).toBeVisible()
    await expectNoPageErrors(browser)
  })

  test('an unknown date shows the not-found page', async ({ app, screen }) => {
    await app.open('/show/9999-99-99')
    await expect(screen.getByText('Page not found', { visible: true })).toBeVisible()
  })

  test('?autoplay=1 starts the show without a click', async ({ app, browser }) => {
    await app.open('/show/1977-05-08?autoplay=1')
    await expect(browser.locator('button.toggleq')).toContainText('2')
    await expectNoPageErrors(browser)
  })

  test('?autoplay=1 without a recording throws no errors', async ({ app, browser }) => {
    await browser.route('**/api/archive/**', r => r.fulfill({ status: 404, json: {} }))
    await app.open('/show/1977-05-08?autoplay=1')
    await expectNoPageErrors(browser)
  })
})
