import { expect } from 'e2e'
import { test, mockAllApis, waitForApp, expectNoPageErrors } from './support'
import { mockArchiveTracks } from './mock-data'

// The home page is rendered on the server from the setlist data in the repository, and the
// featured show changes daily, so these check its shape rather than one show's details.

test.describe('Home page', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/')
  })

  test('renders the "On this day" heading', async ({ screen }) => {
    await expect(screen.getByText(/On this day/i, { visible: true }).first()).toBeVisible()
  })

  test('features a show with its date, opener and closer', async ({ browser }) => {
    const main = browser.locator('.vault-main')
    await expect(main.getByRole('heading', { level: 2 })).toHaveText(/(day), the \d+(st|nd|rd|th) of \w+ 19\d\d/i)
    await expect(main.getByText(/^Opener/i)).toBeVisible()
    await expect(main.getByText(/^Closer/i)).toBeVisible()
  })

  test('"Open setlist" goes to the featured show', async ({ browser, screen }) => {
    await screen.getByRole('link', { name: /Open setlist/ }).click()
    await expect(browser).toHaveURL(/\/show\/19\d\d-\d\d-\d\d$/)
  })

  test('displays the total shows and unique songs counts', async ({ browser }) => {
    await expect(browser.locator('.vault-main .val').filter({ hasText: /^2,3\d\d$/ }).first()).toBeVisible()
    await expect(browser.locator('.vault-main .val').filter({ hasText: /^2\d\d$/ }).first()).toBeVisible()
  })

  test('is complete before any browser-side call answers', async ({ app, browser, screen }) => {
    await browser.route('**/api/**', r => r.abort())
    await app.open('/')
    await expect(screen.getByRole('link', { name: /Open setlist/ })).toBeVisible()
    await expect(browser.locator('.vault-main .skeleton-vault')).toHaveCount(0)
  })

  test('"Play entire show" fills the queue and starts the player', async ({ browser, screen }) => {
    await waitForApp(browser)
    // Only tracks that match the setlist are queued, so name the recording's track after today's opener.
    const opener = await browser.locator('.vault-main a[href^="/song/"]').first().getAttribute('href')
    const track = { ...mockArchiveTracks.tracks[0], title: decodeURIComponent(opener!.replace('/song/', '')) }
    await browser.route('**/api/archive/song-tracks**', r => r.fulfill({ json: { tracks: [track] } }))
    await screen.getByRole('button', { name: /Play entire show/ }).click()
    await expect(browser.locator('.vault-player .meta .title')).not.toContainText('nothing in the deck')
    await expect(browser.locator('button.toggleq')).toContainText('1')
  })

  // Regression: "last refresh 5m ago" was worked out on the server and again in the browser,
  // which made React throw a hydration error and redraw the whole page.
  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})
