import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis, waitForApp, expectNoPageErrors } from './support'

// Facts, positions and versions are rendered on the server from the data in the repository.
// Dates here are history and stay put; totals can move when the data is refreshed.
const main = (browser: Browser) => browser.locator('.vault-main')
const rows = (browser: Browser) => browser.locator('.vault-main tbody tr')

test.describe('Song page', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/song/Dark%20Star')
    await waitForApp(browser)
  })

  test('displays the song title', async ({ browser }) => {
    await expect(main(browser).getByRole('heading', { level: 2 })).toHaveText('Dark Star')
  })

  test('shows the number of performances', async ({ browser }) => {
    await expect(main(browser).getByText(/performed 2\d\d times by the Grateful Dead/)).toBeVisible()
  })

  test('first and last show link to their pages', async ({ browser }) => {
    await expect(main(browser).getByRole('link', { name: /First show/ })).toHaveAttribute('href', '/show/1968-01-17')
    await expect(main(browser).getByRole('link', { name: /Last show/ })).toHaveAttribute('href', /\/show\/\d{4}-\d\d-\d\d/)
  })

  test('action buttons are in a row (not stacked)', async ({ browser }) => {
    const first = await main(browser).getByRole('link', { name: /First show/ }).boundingBox()
    const last = await main(browser).getByRole('link', { name: /Last show/ }).boundingBox()
    expect(Math.abs(first!.y - last!.y)).toBeLessThan(10)
  })

  test('shows where the song was first performed', async ({ browser }) => {
    await expect(main(browser).getByText('Carousel Ballroom · San Francisco').first()).toBeVisible()
  })

  test('shows opener, closer and encore sections with counts', async ({ browser }) => {
    for (const label of ['Opened show', 'Closed show', 'Encore']) {
      await expect(main(browser).getByText(label)).toBeVisible()
    }
    await expect(main(browser).getByText(/^\d+×$/).first()).toBeVisible()
  })

  test('"Play longest version" starts the player', async ({ browser }) => {
    await main(browser).getByRole('button', { name: /Play longest version/ }).click()
    await expect(browser.locator('.vault-player .meta .title')).toContainText('Dark Star')
  })

  test('versions start with the earliest and expand on request', async ({ browser }) => {
    await expect(main(browser).getByRole('heading', { name: /Versions/ })).toBeVisible()
    await expect(rows(browser)).toHaveCount(8)
    await expect(rows(browser).first()).toContainText('1968 · 01 · 17')
    await main(browser).getByRole('button', { name: /Show all \d+/i }).first().click()
    expect(await rows(browser).count()).toBeGreaterThan(200)
  })

  test('sorting by duration and by date reorders rows', async ({ browser }) => {
    await main(browser).getByRole('button', { name: 'Duration ↓' }).click()
    await expect(rows(browser).first()).not.toContainText('1968 · 01 · 17')
    await main(browser).getByRole('button', { name: /^Date/ }).click()
    await expect(rows(browser).first()).toContainText('1968 · 01 · 17')
  })

  test('each version row has a play button', async ({ browser }) => {
    await expect(browser.locator('.vault-main .tbl-play')).toHaveCount(8)
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})

test.describe('Song page — venue filter', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/song/Dark%20Star?venue=Winterland%20Arena')
  })

  test('only lists versions from that venue', async ({ browser }) => {
    await expect(rows(browser).first()).toBeVisible()
    const all = await rows(browser).count()
    expect(all).toBeGreaterThan(0)
    await expect(rows(browser).filter({ hasText: 'Winterland Arena' })).toHaveCount(all)
  })

  test('hides opener and closer sections with no show at that venue', async ({ browser }) => {
    await expect(rows(browser).first()).toBeVisible()
    await expect(main(browser).getByText('Opened show')).toHaveCount(0)
    await expect(main(browser).getByText('Closed show')).toHaveCount(0)
  })

  test('× clears the filter', async ({ browser }) => {
    await browser.locator('a[title="Clear venue filter"]').click()
    await expect(browser).toHaveURL(/\/song\/Dark%20Star$/)
    await expect(rows(browser).first()).toContainText('Carousel Ballroom')
  })

  test('no JS errors with venue filter', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})

test.describe('Song page — errors', () => {
  test('an unknown song shows the not-found page', async ({ app, browser, screen }) => {
    await mockAllApis(browser)
    await app.open('/song/zzz-not-a-song')
    await expect(screen.getByText('Page not found', { visible: true })).toBeVisible()
  })

  test('says so when no recording exists for a version', async ({ app, browser }) => {
    await mockAllApis(browser)
    await browser.route('**/api/archive/resolve-show**', r => r.fulfill({ status: 404, json: {} }))
    await app.open('/song/Dark%20Star')
    await waitForApp(browser)
    // Versions without a known recording show no duration and are looked up on Archive.org.
    await rows(browser).filter({ hasText: '—' }).first().getByRole('button').click()
    await expect(main(browser).getByText(/No Archive.org recording found/)).toBeVisible()
  })
})
