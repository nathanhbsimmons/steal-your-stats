import { expect } from 'e2e'
import { test, mockAllApis, expectNoPageErrors } from './support'

// The page groups by UTC day, so near midnight "an hour ago" would be yesterday.
const NOW = Date.UTC(2026, 0, 15, 12)

const mockPlayLog = [
  {
    timestamp: NOW - 3600000,
    trackName: 'gd77-05-08d1t01.mp3',
    showDate: '1977-05-08',
    venue: 'Barton Hall',
    city: 'Ithaca',
    duration: 312,
  },
  {
    timestamp: NOW - 7200000,
    trackName: 'gd72-05-26d1t01.mp3',
    showDate: '1972-05-26',
    venue: 'Strand Lyceum',
    city: 'London',
    duration: 540,
  },
]

test.describe('Recent play log page — empty state', () => {
  test('shows empty-state message when log is empty', async ({ app, browser, screen }) => {
    await mockAllApis(browser)
    await app.open('/recent')
    await expect(screen.getByText(/Nothing played yet/)).toBeVisible({ timeout: 8_000 })
  })

  test('renders page heading', async ({ app, browser, screen }) => {
    await mockAllApis(browser)
    await app.open('/recent')
    await expect(screen.getByRole('heading', { name: /play log/i })).toBeVisible({ timeout: 8_000 })
  })

  test('lede shows 0 tracks when empty', async ({ app, browser, screen }) => {
    await mockAllApis(browser)
    await app.open('/recent')
    await expect(screen.getByText(/The deck has not yet been played/)).toBeVisible({ timeout: 8_000 })
  })

  test('no JS errors on empty load', async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/recent')
    await expectNoPageErrors(browser)
  })
})

test.describe('Recent play log page — with entries', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await browser.clock.setFixedTime(NOW)
    // Seed localStorage before navigating
    await browser.addInitScript((data) => {
      localStorage.setItem('steal-your-stats-play-log', JSON.stringify(data))
    }, mockPlayLog)
    await app.open('/recent')
  })

  test('shows the play log entries', async ({ screen }) => {
    await expect(screen.getByText('gd77-05-08d1t01.mp3', { exact: false })).toBeVisible({ timeout: 8_000 })
    await expect(screen.getByText('gd72-05-26d1t01.mp3', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('shows venue and show date for each entry', async ({ screen }) => {
    await expect(screen.getByText('1977-05-08', { exact: false }).first()).toBeVisible({ timeout: 8_000 })
    await expect(screen.getByText('Barton Hall', { exact: false }).first()).toBeVisible({ timeout: 8_000 })
  })

  test('shows "Today" day heading for recent entries', async ({ screen }) => {
    await expect(screen.getByText('Today', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('shows formatted duration for tracks', async ({ screen }) => {
    // 312 seconds = 5:12, 540 seconds = 9:00
    await expect(screen.getByText('5:12', { exact: false })).toBeVisible({ timeout: 8_000 })
    await expect(screen.getByText('9:00', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('lede updates to show track and day count', async ({ screen }) => {
    await expect(screen.getByText(/2 tracks/).first()).toBeVisible({ timeout: 8_000 })
  })

  test('no JS errors with play log entries', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})
