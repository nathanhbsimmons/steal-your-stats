import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis, waitForApp, expectNoPageErrors } from './support'

// The catalog ships with the page and is filtered in the browser, so there is no call to mock.
// MobileShell keeps a hidden copy of the list, hence the desktop scope.
const main = (browser: Browser) => browser.locator('.vault-main')
const song = (browser: Browser, title: string) => browser.locator(`.vault-main a[href="/song/${encodeURIComponent(title)}"]`)

test.describe('Songs catalog page', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/songs')
    await waitForApp(browser)
  })

  test('renders page heading and the number of titles', async ({ browser }) => {
    await expect(main(browser).getByRole('heading', { level: 2, name: /catalog/i })).toBeVisible()
    const count = Number((await main(browser).getByText(/\d+ unique titles/).textContent())!.match(/\d+/)![0])
    await expect(browser.locator('.vault-main a.song')).toHaveCount(count)
  })

  test('groups songs by letter', async ({ browser }) => {
    const group = browser.locator('.vault-main .alpha .group').filter({ has: browser.locator('h4').filter({ hasText: /^D$/ }) })
    await expect(group.getByRole('link', { name: /^Dark Star/ })).toBeVisible()
  })

  test('filter narrows results, ignores case and updates the count', async ({ browser, screen }) => {
    await screen.getByRole('textbox', { name: 'Filter songs' }).fill('DARK STAR')
    await expect(main(browser).getByText('1 result for "DARK STAR".')).toBeVisible()
    await expect(song(browser, 'Dark Star')).toBeVisible()
    await expect(song(browser, 'Althea')).toHaveCount(0)
  })

  test('shows "No songs match" when filter returns nothing', async ({ browser, screen }) => {
    await screen.getByRole('textbox', { name: 'Filter songs' }).fill('zzznomatch')
    await expect(main(browser).getByText(/No songs match/)).toBeVisible()
  })

  test('clear button resets the filter', async ({ browser, screen }) => {
    const input = screen.getByRole('textbox', { name: 'Filter songs' })
    await input.fill('Dark')
    await expect(song(browser, 'Althea')).toHaveCount(0)
    await screen.getByRole('button', { name: 'Clear filter' }).click()
    await expect(song(browser, 'Althea')).toBeVisible()
    await expect(input).toBeFocused()
  })

  test('clicking a song navigates to song page', async ({ browser }) => {
    await song(browser, 'Dark Star').click()
    await expect(browser).toHaveURL(/\/song\/Dark%20Star/)
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})
