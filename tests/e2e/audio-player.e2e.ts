import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis, waitForApp, expectNoPageErrors } from './support'

// Archive.org is replaced by 30 seconds of silence, so the player really loads and plays a file.
const player = (browser: Browser) => browser.locator('.vault-player')
const title = (browser: Browser) => browser.locator('.vault-player .meta .title')
const queueButton = (browser: Browser) => browser.locator('button.toggleq')

async function playVersion(browser: Browser, row = 0) {
  await browser.locator('.vault-main .tbl-play').nth(row).click()
}

const audioTime = (browser: Browser) =>
  browser.evaluate(() => document.querySelector('audio')!.currentTime)

test.beforeEach(async ({ app, browser }) => {
  await mockAllApis(browser)
  await app.open('/song/Dark%20Star')
  await waitForApp(browser)
})

test.describe('VaultPlayer — initial state', () => {
  test('is empty, with every control present', async ({ browser }) => {
    await expect(title(browser)).toContainText('nothing in the deck')
    await expect(queueButton(browser)).toContainText('0')
    for (const name of ['Previous', 'Play', 'Next']) {
      await expect(player(browser).getByRole('button', { name })).toBeVisible()
    }
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})

test.describe('VaultPlayer — playback', () => {
  test('playing a version loads it, starts it and moves the clock', async ({ browser }) => {
    await playVersion(browser)
    await expect(title(browser)).toContainText('Dark Star')
    await expect(queueButton(browser)).toContainText('1')
    await expect(player(browser).getByRole('button', { name: 'Pause' })).toBeVisible()
    await expect(browser.locator('.vault-player .time.right')).toHaveText('0:30')
    await expect(browser.locator('.vault-player .time').first()).toHaveText('0:01')
  })

  test('pause stops the clock and play resumes it', async ({ browser }) => {
    await playVersion(browser)
    await expect(browser.locator('.vault-player .time').first()).toHaveText('0:01')
    await player(browser).getByRole('button', { name: 'Pause' }).click()
    await expect(player(browser).getByRole('button', { name: 'Play' })).toBeVisible()
    expect(await browser.evaluate(() => document.querySelector('audio')!.paused)).toBe(true)
    const paused = await audioTime(browser)
    await player(browser).getByRole('button', { name: 'Play' }).click()
    await expect.poll(() => audioTime(browser)).toBeGreaterThan(paused)
  })

  test('the seek bar jumps to a later point', async ({ browser }) => {
    await playVersion(browser)
    await expect(browser.locator('.vault-player .time.right')).toHaveText('0:30')
    await player(browser).getByRole('slider', { name: 'Seek' }).fill('20')
    await expect.poll(() => audioTime(browser)).toBeGreaterThan(19)
  })

  test('Next and Previous move through the queue', async ({ browser }) => {
    await playVersion(browser, 0)
    await expect(queueButton(browser)).toContainText('1')
    await playVersion(browser, 1)
    await expect(queueButton(browser)).toContainText('2')
    // The newest pick goes to the front of the queue.
    await expect(title(browser)).toContainText('1968-01-20')
    await queueButton(browser).click()
    await browser.locator('.qrow-btn').nth(1).click()
    await expect(title(browser)).toContainText('1968-01-17')
    await player(browser).getByRole('button', { name: 'Previous' }).click()
    await expect(title(browser)).toContainText('1968-01-20')
    // Next drops the track it leaves.
    await player(browser).getByRole('button', { name: 'Next' }).click()
    await expect(title(browser)).toContainText('1968-01-17')
    await expect(queueButton(browser)).toContainText('1')
  })
})

test.describe('VaultPlayer — queue', () => {
  test('the drawer lists queued tracks and can be cleared', async ({ browser, screen }) => {
    await playVersion(browser)
    await expect(queueButton(browser)).toContainText('1')
    await queueButton(browser).click()
    const drawer = screen.getByRole('region', { name: 'Play queue' })
    await expect(browser.locator('.vault-queue .qrow')).toHaveCount(1)
    await drawer.getByRole('button', { name: /Clear queue/ }).click()
    await expect(queueButton(browser)).toContainText('0')
  })

  test('the queue survives a reload', async ({ browser }) => {
    await playVersion(browser)
    // The queue is saved 300 ms after it changes.
    await expect.poll(() => browser.evaluate(() => localStorage.getItem('steal-your-stats-audio-queue') ?? '')).toContain('Dark Star')
    await browser.reload()
    await expect(queueButton(browser)).toContainText('1')
  })
})

test.describe('VaultPlayer — keyboard shortcuts', () => {
  test('Space with an empty queue throws no errors', async ({ browser }) => {
    await browser.keyboard.press('Space')
    await expectNoPageErrors(browser)
  })

  test('ArrowRight while playing throws no errors', async ({ browser }) => {
    await playVersion(browser)
    await expect(title(browser)).toContainText('Dark Star')
    await browser.keyboard.press('ArrowRight')
    await expectNoPageErrors(browser)
  })
})
