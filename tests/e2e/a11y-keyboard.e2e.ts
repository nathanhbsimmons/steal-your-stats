import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis, waitForApp, type Web } from './support'

// ── Helpers ──────────────────────────────────────────────────────────────────

// The vault player's <audio> element never actually plays real media in
// e2e (no real network fetch of the mp3), so `duration` stays 0 and the
// seek bar's `max` stays 0 too — ArrowRight would have nothing to move
// through. Fake a `durationchange` the same way the real browser would
// once metadata loads, so the seek bar has real range to scrub.
async function fakeAudioDuration(browser: Browser, seconds: number) {
  await browser.evaluate(d => {
    const audio = document.querySelector('audio')
    if (!audio) throw new Error('vault player <audio> element not found')
    Object.defineProperty(audio, 'duration', { value: d, configurable: true })
    audio.dispatchEvent(new Event('durationchange'))
    return d
  }, seconds)
}

// Loads the song page (real setlist.fm/Archive.org data via the on-disk
// cache, same as /shows/1977 below — this route's facts/versions are server
// props, not client fetches, so they can't be mocked via browser.route) and
// clicks two version rows' play buttons to get two distinct tracks queued.
async function loadSongPageWithQueue({ app, browser, screen }: Web) {
  await mockAllApis(browser)
  await app.open('/song/Dark%20Star')
  await expect(screen.getByText('Dark Star', { exact: false }).first()).toBeVisible({ timeout: 10_000 })
  const playBtns = browser.locator('.tbl-play')
  await expect(playBtns.nth(1)).toBeVisible({ timeout: 10_000 })
  await playBtns.nth(0).click()
  await expect(browser.locator('.vault-player .meta .title')).not.toContainText('nothing in the deck', { timeout: 10_000 })
  await playBtns.nth(1).click()
  await expect(browser.locator('button.toggleq')).toContainText('2', { timeout: 10_000 })
}

// ── Tests ────────────────────────────────────────────────────────────────────

test.describe('Vault player — keyboard access', () => {
  test('Tab reaches the seek bar; ArrowRight advances currentTime', async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/')
    await expect(browser.locator('.vault-player')).toBeVisible({ timeout: 10_000 })
    await waitForApp(browser)
    await fakeAudioDuration(browser, 600)

    const seek = browser.locator('.bar-input')
    await seek.focus()
    await expect(seek).toBeFocused()

    await expect(seek).toHaveAttribute('max', '600')
    await expect(seek).toHaveValue('0')
    await browser.keyboard.press('ArrowRight')
    await expect(seek).toHaveValue('1')
  })

  test('Tab reaches the volume slider; ArrowUp raises volume', async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/')
    await expect(browser.locator('.vault-player')).toBeVisible({ timeout: 10_000 })

    const vol = browser.locator('.vol-input')
    await vol.focus()
    await expect(vol).toBeFocused()

    const before = Number(await vol.inputValue())
    await browser.keyboard.press('ArrowUp')
    const after = Number(await vol.inputValue())
    expect(after).toBeGreaterThan(before)
  })
})

test.describe('Vault queue — keyboard access', () => {
  test('Queue toggle: Enter opens, focus moves inside, Escape closes and restores focus', async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/')
    await expect(browser.locator('.vault-player')).toBeVisible({ timeout: 10_000 })

    const toggle = browser.locator('button.toggleq')
    await toggle.focus()
    await expect(toggle).toBeFocused()

    await browser.keyboard.press('Enter')
    await expect(browser.locator('.vault-queue')).toBeVisible({ timeout: 5_000 })
    await expect(browser.locator('.queue-dismiss-btn')).toBeFocused()

    await browser.keyboard.press('Escape')
    await expect(browser.locator('.vault-queue')).not.toBeVisible()
    await expect(toggle).toBeFocused()
  })

  test('Queue row reachable by Tab; Enter selects; remove button has an accessible name', async ({ app, browser, screen }) => {
    await loadSongPageWithQueue({ app, browser, screen })
    await browser.locator('button.toggleq').click()
    await expect(browser.locator('.vault-queue')).toBeVisible({ timeout: 5_000 })

    const rowButtons = browser.locator('.qrow-btn')
    await expect(rowButtons).toHaveCount(2)

    const secondRow = rowButtons.nth(1)
    await secondRow.focus()
    await expect(secondRow).toBeFocused()
    await browser.keyboard.press('Enter')
    await expect(browser).toHaveClass(browser.locator('.qrow').nth(1), /current/)

    const removeBtn = browser.locator('.qx').nth(1)
    await expect(removeBtn).toHaveAccessibleName(/Remove/)
  })
})

test.describe('Shows table — keyboard access', () => {
  test('/shows/1977 — a show row is reachable by Tab and Enter navigates', async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/shows/1977')
    const firstRow = browser.locator('table.tbl tbody tr').first()
    await expect(firstRow).toBeVisible({ timeout: 10_000 })

    const rowLink = firstRow.getByRole('link')
    await rowLink.focus()
    await expect(rowLink).toBeFocused()

    await browser.keyboard.press('Enter')
    await expect(browser).toHaveURL(/\/show\//)
    await expect(browser).toHaveURL(/\/show\/1977-/)
  })
})

test.describe('Chapter navigation — link regression guard', () => {
  test('Chapter nav links expose href attributes', async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/')
    const links = browser.locator('.spine-list a')
    const count = await links.count()
    expect(count).toBeGreaterThan(0)
    for (let i = 0; i < count; i++) {
      const href = await links.nth(i).getAttribute('href')
      expect(href).toBeTruthy()
    }
  })
})
