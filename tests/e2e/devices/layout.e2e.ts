import { expect, type Locator } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis, expectNoPageErrors } from '../support'
import { mockSongsList } from '../mock-data'

// Runs on every screen in e2e.devices.config.ts. Under 768px wide the app shows MobileShell
// (bottom tabs, the deck); from 768px it shows the desktop pages, also on a tablet.

const MOBILE_MAX = 767
const viewport = (browser: Browser) => browser.evaluate(() => ({ width: innerWidth, height: innerHeight }))
const isMobile = async (browser: Browser) => (await viewport(browser)).width <= MOBILE_MAX

/** MobileShell is in the page at every size, so one of its buttons shows when React runs. */
async function waitForReact(browser: Browser) {
  await expect.poll(() => browser.evaluate(() => {
    const tab = document.querySelector('.mv-tab')
    return !!tab && Object.keys(tab).some(key => key.startsWith('__reactProps'))
  }), { timeout: 15_000 }).toBe(true)
}

async function expectOnScreen(browser: Browser, control: Locator) {
  await expect(control).toBeVisible()
  const { width, height } = await viewport(browser)
  const box = (await control.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  // Firefox snaps a box to device pixels, which at three per CSS pixel can add a fraction.
  expect(box.x + box.width).toBeLessThan(width + 0.5)
  expect(box.y + box.height).toBeLessThan(height + 0.5)
}

const everywhere = [
  '/', '/songs', '/song/Dark%20Star', '/shows', '/shows/1977', '/show/1977-05-08', '/stats', '/search', '/support',
]
// MobileShell has no screen for these yet: a phone shows only the header and
// the tabs. Move a page to `everywhere` once it gets one.
const wideOnly = [
  '/recent', '/artists', '/member/jerry-garcia', '/venues', '/venues/fillmore-east-new-york',
  '/eras', '/eras/europe72', '/tour-map', '/export',
]
// Known bug: on some of the wide touch screens these pages are wider than the screen, so the page
// scrolls sideways. Remove a page once it fits; the check then keeps it that way.
const knownTooWide = [
  '/song/Dark%20Star', '/shows', '/shows/1977', '/stats', '/member/jerry-garcia', '/eras', '/eras/europe72', '/export',
]

test.beforeEach(async ({ browser }) => {
  await mockAllApis(browser)
  await browser.route('**/api/songs**', r => r.fulfill({ json: mockSongsList }))
})

// Without this the wide screens would show the desktop layout and test nothing new.
test('the page sees a touch screen', async ({ app, browser }) => {
  await app.open('/')
  expect(await browser.evaluate(() => ({
    coarse: matchMedia('(pointer: coarse)').matches,
    noHover: matchMedia('(hover: none)').matches,
  }))).toEqual({ coarse: true, noHover: true })
})

test.describe('Pages fit the screen', () => {
  for (const path of [...everywhere, ...wideOnly]) {
    test(`${path} ${knownTooWide.includes(path) ? 'has content' : 'has content, fits the width'} and throws no errors`, async ({ app, browser }) => {
      await app.open(path)
      await waitForReact(browser)
      const mobile = await isMobile(browser)
      const content = mobile ? '.mv-scroll' : '.vault-main'
      if (mobile && wideOnly.includes(path)) {
        // Nothing to show, but the visitor can still leave.
        await expectOnScreen(browser, browser.locator('.mv-tab').first())
      } else {
        // MobileShell's header alone is about 60 characters.
        await expect.poll(() => browser.evaluate(
          selector => document.querySelector<HTMLElement>(selector)!.innerText.length, content,
        )).toBeGreaterThan(100)
      }
      await expectNoPageErrors(browser)
      if (!mobile && knownTooWide.includes(path)) return
      expect(await browser.evaluate(selector => {
        const box = document.querySelector(selector)!
        return Math.max(box.scrollWidth - box.clientWidth, document.documentElement.scrollWidth - innerWidth)
      }, content)).toBeLessThanOrEqual(0)
    })
  }
})

test.describe('Getting around by touch', () => {
  test('the navigation is on screen and opens the songs page', async ({ app, browser, screen }) => {
    await app.open('/')
    await waitForReact(browser)
    // Bottom tabs on a phone; the sidebar, or a touch bar where there is one, on wider screens.
    const songs = screen.getByRole(await isMobile(browser) ? 'button' : 'link', { name: /Songs/, visible: true }).first()
    await expectOnScreen(browser, songs)
    await songs.tap()
    await expect(browser).toHaveURL('/songs')
  })

  test('search finds a show and opens it', async ({ app, browser }) => {
    await app.open('/search')
    await waitForReact(browser)
    const mobile = await isMobile(browser)
    const content = browser.locator(mobile ? '.mv-scroll' : '.page-grid')
    const input = mobile
      ? content.getByRole('textbox', { name: 'Search the catalog' })
      : content.getByRole('searchbox', { name: 'Search' })
    await input.tap()
    await input.fill('barton hall 5/8/77')
    await content.getByRole('link').filter({ hasText: 'Barton Hall' }).first().tap()
    await expect(browser).toHaveURL('/show/1977-05-08')
  })
})

test.describe('Playing music by touch', () => {
  test('a version plays, and its controls stay on screen', async ({ app, browser }) => {
    await app.open('/song/Dark%20Star')
    await waitForReact(browser)
    const mobile = await isMobile(browser)
    // On a phone this opens the deck; elsewhere the player bar is always there.
    await browser.locator(mobile ? '.mv-version .mv-vbtn' : '.vault-main .tbl-play').first().tap()

    // The same button turns into Play. The deck has a second one, over the tape reel.
    const button = (name: string) => browser.locator(`${mobile ? '.mv-iconbtn.play' : '.vault-player button'}[aria-label="${name}"]`)
    await expectOnScreen(browser, button('Pause'))
    await expect.poll(() => browser.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(0)
    await button('Pause').tap()
    await expect(button('Play')).toBeVisible()
    expect(await browser.evaluate(() => document.querySelector('audio')!.paused)).toBe(true)
  })

  test('the queue opens and can be cleared', async ({ app, browser, screen }) => {
    await app.open('/song/Dark%20Star')
    await waitForReact(browser)
    const mobile = await isMobile(browser)
    await browser.locator(mobile ? '.mv-version .mv-vbtn' : '.vault-main .tbl-play').first().tap()
    await expect(screen.getByRole('button', { name: 'Pause', visible: true }).first()).toBeVisible()
    if (!mobile) await browser.locator('button.toggleq').tap()

    const rows = browser.locator(mobile ? '.mv-qrow' : '.vault-queue .qrow')
    await expect(rows).toHaveCount(1)
    await screen.getByRole('button', { name: /Clear queue/, visible: true }).tap()
    await expect(rows).toHaveCount(0)
  })

  test('the player follows you to other pages', async ({ app, browser, screen }) => {
    await app.open('/song/Dark%20Star')
    await waitForReact(browser)
    if (await isMobile(browser)) {
      await browser.locator('.mv-version .mv-vbtn').first().tap()
      await expect(screen.getByRole('button', { name: 'Pause', visible: true }).first()).toBeVisible()
      await screen.getByRole('button', { name: /Stats/, visible: true }).tap()
      await expect(browser).toHaveURL('/stats')
      await expectOnScreen(browser, browser.locator('.mv-mini-open'))
      await browser.locator('.mv-mini-open').tap()
      await expect(browser.locator('.mv-reel')).toBeVisible()
    } else {
      await browser.locator('.vault-main .tbl-play').first().tap()
      await browser.locator('.vault-main .crumbs a').filter({ hasText: /songs/i }).tap()
      await expect(browser).toHaveURL('/songs')
      await expectOnScreen(browser, browser.locator('.vault-player').getByRole('button', { name: 'Pause' }))
    }
  })
})
