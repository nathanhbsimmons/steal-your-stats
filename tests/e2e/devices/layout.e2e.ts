import { expect, type Locator } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis, expectNoPageErrors } from '../support'
import { mockSongsList } from '../mock-data'
import { ONE_BAR, PHONE_LAYOUT } from '../../../lib/phone-layout'

// Runs on every screen in e2e.devices.config.ts. A phone, also held sideways, gets
// MobileShell (bottom tabs, the deck); wider screens get the desktop pages, also a tablet.

const viewport = (browser: Browser) => browser.evaluate(() => ({ width: innerWidth, height: innerHeight }))
const isMobile = (browser: Browser) => browser.evaluate(query => matchMedia(query).matches, PHONE_LAYOUT)

/** A phone held sideways, where the player sits beside the tabs and the deck opens above it. */
const hasOneBar = (browser: Browser) => browser.evaluate(query => matchMedia(query).matches, ONE_BAR)

/** MobileShell is in the page at every size, so one of its buttons shows when React runs. */
async function waitForReact(browser: Browser) {
  await expect.poll(() => browser.evaluate(() => {
    const tab = document.querySelector('.mv-tab')
    return !!tab && Object.keys(tab).some(key => key.startsWith('__reactProps'))
  }), { timeout: 15_000 }).toBe(true)
}

/** The offset that sets a pop-over apart from the page, on the side where the page shows. */
async function expectRedOffset(browser: Browser, selector: string) {
  const { shadow, left, right, width, top } = await browser.evaluate(sel => {
    const el = document.querySelector(sel as string)!
    const { left, right, top } = el.getBoundingClientRect()
    return { shadow: getComputedStyle(el).boxShadow, left, right, top, width: innerWidth }
  }, selector)
  expect(shadow).toMatch(left < width - right ? /^rgb\(168, 57, 31\) 4px 4px 0px/ : /^rgb\(168, 57, 31\) -4px 4px 0px/)
  expect(top).toBeGreaterThan(0)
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
// MobileShell has no screen of its own for these: on a phone the ordinary page
// shows between the phone header and the tabs (lib/mobile-routes.ts).
const phonePages = [
  '/recent', '/artists', '/member/jerry-garcia', '/venues', '/venues/fillmore-east-new-york',
  '/eras', '/eras/europe72', '/tour-map', '/export', '/no-such-page',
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
  for (const path of [...everywhere, ...phonePages]) {
    test(`${path} has content, fits the width and throws no errors`, async ({ app, browser }) => {
      await app.open(path)
      await waitForReact(browser)
      const mobile = await isMobile(browser)
      const onPhonePage = mobile && phonePages.includes(path)
      const content = mobile && !onPhonePage ? '.mv-scroll' : '.vault-main'
      // An empty screen still shows the phone header: at most 60 characters. The shortest real
      // page, /search with the masthead hidden on a short screen, has about 100.
      await expect.poll(() => browser.evaluate(
        selector => document.querySelector<HTMLElement>(selector)!.innerText.length, content,
      )).toBeGreaterThan(80)
      if (onPhonePage) {
        await expectOnScreen(browser, browser.locator('.mv-dock .mv-tab.active').filter({ hasText: 'More' }))
        // The end of the page clears the tabs.
        await expect.poll(() => browser.evaluate(() => {
          scrollTo(0, document.documentElement.scrollHeight)
          const bottom = document.querySelector('.vault-main .page-grid')!.getBoundingClientRect().bottom
          return bottom - document.querySelector('.mv-dock')!.getBoundingClientRect().top
        })).toBeLessThanOrEqual(0)
      }
      await expectNoPageErrors(browser)
      expect(await browser.evaluate(selector => {
        const box = document.querySelector(selector)!
        return Math.max(box.scrollWidth - box.clientWidth, document.documentElement.scrollWidth - innerWidth)
      }, content)).toBeLessThanOrEqual(0)
    })
  }
})

test.describe('Room for the page', () => {
  test('a phone held sideways gets the phone layout, a tablet does not', async ({ app, browser }) => {
    await app.open('/')
    await waitForReact(browser)
    const { width, height } = await viewport(browser)
    const phone = width < 768 || height < 500
    await expect(browser.locator('.mv-dock')).toBeVisible({ visible: phone })
    await expect(browser.locator('.vault-main')).toBeVisible({ visible: !phone })
  })

  test('the bars leave most of the screen to the page, also with a track loaded', async ({ app, browser }) => {
    await app.open('/song/Dark%20Star')
    await waitForReact(browser)
    const mobile = await isMobile(browser)
    await browser.locator(mobile ? '.mv-version .mv-vbtn' : '.vault-main .tbl-play').first().tap()
    await expect.poll(() => browser.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(0)
    // On an upright phone playing opens the deck, at '/'. Leaving before it is there would race with it.
    if (mobile && !await hasOneBar(browser)) await expect(browser).toHaveURL('/')
    // The queue is saved a moment after it changes, and comes back on the next page.
    await expect.poll(() => browser.evaluate(() => localStorage.getItem('steal-your-stats-audio-queue'))).toContain('Dark Star')
    const shares: Record<string, number> = {}
    const underTitle: Record<string, number> = {}
    for (const path of [...everywhere, ...phonePages]) {
      await browser.goto(path)
      await waitForReact(browser)
      if (mobile) await expect(browser.locator('.mv-mini')).toBeVisible()
      const seen = await browser.evaluate(() => {
        // Points down the middle of the screen that no header or bar covers.
        const bars = '.mv-mast, .mv-chapter, .mv-dock, .top-band, .touch-nav, .vault-player'
        const points = Array.from({ length: 100 }, (_, i) => (i + 0.5) / 100 * innerHeight)
        const free = points.filter(y => !document.elementFromPoint(innerWidth / 2, y)?.closest(bars))
        const titles = [...document.querySelectorAll<HTMLElement>('.page-head, .mv-song-hero, .mv-show-hero, .mv-bigfig, .mv-preplay')]
          .filter(el => el.offsetParent)
          .map(el => el.getBoundingClientRect().bottom)
        return { share: free.length, underTitle: free.at(-1)! - Math.max(0, ...titles) }
      })
      shares[path] = seen.share
      underTitle[path] = Math.round(seen.underTitle)
    }
    const { width, height } = await viewport(browser)
    expect(Object.entries(shares).filter(([, share]) => share < (width > height && height < 500 ? 70 : 65))).toEqual([])
    // What the page is about starts above the bars, not only its title. The very shortest pages can't fit both.
    if (height > 300) expect(Object.entries(underTitle).filter(([, px]) => px < 50)).toEqual([])
  })

  test('turning the device keeps the music, and the bars fit the new shape', async ({ app, browser }) => {
    await app.open('/song/Dark%20Star')
    await waitForReact(browser)
    await browser.locator(await isMobile(browser) ? '.mv-version .mv-vbtn' : '.vault-main .tbl-play').first().tap()
    await expect.poll(() => browser.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(0)
    const { width, height } = await viewport(browser)
    for (const size of [{ width: height, height: width }, { width, height }]) {
      await browser.setViewport(size)
      const mobile = await isMobile(browser)
      await expect(browser.locator('.mv-dock')).toBeVisible({ visible: mobile })
      await expect(browser.locator('.vault-main')).toBeVisible({ visible: !mobile })
      expect(await browser.evaluate(() => document.querySelector('audio')!.paused)).toBe(false)
      await expectOnScreen(browser, browser.locator(mobile ? '.mv-dock .mv-tab' : '.touch-tabs a, .touch-tabs button').filter({ hasText: 'More' }))
      expect(await browser.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    }
  })

  test('the song title and every tab label have room in the bars', async ({ app, browser }) => {
    await app.open('/song/Dark%20Star')
    await waitForReact(browser)
    const mobile = await isMobile(browser)
    await browser.locator(mobile ? '.mv-version .mv-vbtn' : '.vault-main .tbl-play').first().tap()
    if (mobile) {
      if (!await hasOneBar(browser)) await expect(browser).toHaveURL('/')
      await browser.locator('.mv-dock .mv-tab').filter({ hasText: 'Songs' }).tap()
    }
    const title = browser.locator(mobile ? '.mv-mini .title' : '.vault-player .now .title')
    await expect(title).toContainText('Dark Star')
    expect((await title.boundingBox())!.width).toBeGreaterThan(50)
    // Measures the words themselves, which can be wider than the tab that holds them.
    const overlaps = await browser.evaluate(() => {
      const labels = [...document.querySelectorAll<HTMLElement>('.mv-tab, .touch-tabs a, .touch-tabs button')]
        .filter(tab => tab.getClientRects().length > 0)
        .map(tab => {
          const words = document.createRange()
          words.selectNodeContents(tab)
          const { left, right } = words.getBoundingClientRect()
          return { name: tab.textContent, left, right }
        })
      return labels.filter((label, i) => label.left < 0 || label.right > (labels[i + 1]?.left ?? innerWidth))
    })
    expect(overlaps).toEqual([])
  })

  test('sideways, the deck opens straight up from the player and the tabs stay put', async ({ app, browser }) => {
    await app.open('/song/Dark%20Star')
    await waitForReact(browser)
    if (!await hasOneBar(browser)) return
    const tabs = () => browser.evaluate(() =>
      [...document.querySelectorAll('.mv-tab')].map(tab => Math.round(tab.getBoundingClientRect().left)))
    const before = await tabs()
    const deck = browser.locator('.mv-deck-pop')
    const player = browser.locator('.mv-mini')

    await browser.locator('.mv-version .mv-vbtn').first().tap()
    await expect(browser.locator('.mv-mini .title')).toContainText('Dark Star')
    await expect(deck).toBeVisible()
    await expect(browser.locator('.mv-deck-pop .mv-qrow')).toHaveCount(1)
    expect(await tabs()).toEqual(before)
    // Measured once it has finished opening.
    await expect.poll(async () => {
      const [panel, bar] = [(await deck.boundingBox())!, (await player.boundingBox())!]
      return Math.max(Math.abs(panel.x - bar.x), Math.abs(panel.width - bar.width), Math.abs(panel.y + panel.height - bar.y))
    }).toBeLessThan(1.5)
    await expectOnScreen(browser, browser.locator('.mv-deck-pop .mv-deck-close'))
    await expectOnScreen(browser, browser.locator('.mv-deck-pop .mv-iconbtn.play'))
    await expectOnScreen(browser, browser.locator('.mv-deck-pop .mv-bar-input'))
    await expect(browser).toHaveURL('/song/Dark%20Star')

    await expectRedOffset(browser, '.mv-deck-pop')

    await browser.locator('.mv-mini .mv-mini-open').tap()
    await expect(deck).toHaveCount(0)
    await browser.locator('.mv-tab-deck').tap()
    await expect(deck).toBeVisible()
    // The page beside it is still there to use, and a tap on it puts the deck away.
    await browser.locator('.mv-chapter .pg').tap()
    await expect(deck).toHaveCount(0)
    expect(await tabs()).toEqual(before)
  })

  test('sideways, More opens above its tab, on the right', async ({ app, browser }) => {
    await app.open('/')
    await waitForReact(browser)
    if (!await hasOneBar(browser)) return
    await browser.locator('.mv-more .mv-tab').tap()
    await expectRedOffset(browser, '.mv-more-list')
    const list = (await browser.locator('.mv-more-list').boundingBox())!
    const tab = (await browser.locator('.mv-more .mv-tab').boundingBox())!
    expect(list.x).toBeGreaterThan((await viewport(browser)).width / 2 - 1)
    expect(Math.abs(list.x + list.width - tab.x - tab.width)).toBeLessThan(1.5)
    for (const link of await browser.locator('.mv-more-list a').all()) {
      await expectOnScreen(browser, link)
      expect((await link.boundingBox())!.height).toBeGreaterThan(43.5)
    }
  })

  test('sideways, Stats fills the width and starts every column above the bar', async ({ app, browser }) => {
    await app.open('/stats')
    await waitForReact(browser)
    if (!await hasOneBar(browser)) return
    await expect(browser.locator('.mv-stats-songs')).toBeVisible()
    const { figures, columns, bar, right } = await browser.evaluate(() => {
      const box = (el: Element) => { const { left, right, top } = el.getBoundingClientRect(); return { left, right, top } }
      return {
        figures: [...document.querySelectorAll('.mv-stats .mv-bigfig, .mv-stats .mv-kpi-quad .cell')].map(box),
        columns: [...document.querySelectorAll('.mv-stats > section')].map(box),
        bar: document.querySelector('.mv-dock')!.getBoundingClientRect().top,
        right: document.querySelector('.mv-stats')!.getBoundingClientRect().right,
      }
    })
    expect(new Set(figures.map(figure => Math.round(figure.top))).size).toBe(1)
    expect(Math.abs(figures.at(-1)!.right - right)).toBeLessThan(1.5)
    const [songs, positions, eras] = columns
    expect(Math.abs(songs.top - positions.top)).toBeLessThan(1.5)
    expect(songs.top).toBeLessThan(bar - 40)
    expect(Math.abs(positions.left - songs.right)).toBeLessThan(1.5)
    expect(Math.abs(positions.right - right)).toBeLessThan(1.5)
    expect(Math.abs(eras.left - positions.left)).toBeLessThan(1.5)
  })

  test('the fade beside a sideways page meets its background and lets taps through', async ({ app, browser }) => {
    await app.open('/')
    await waitForReact(browser)
    // Which browsers get it is checked in test/use-side-strips.test.ts.
    const { fade, page, hit } = await browser.evaluate(() => {
      document.documentElement.setAttribute('data-side-strips', '')
      return {
        fade: getComputedStyle(document.documentElement, '::after').backgroundImage,
        page: getComputedStyle(document.body).backgroundColor,
        hit: document.elementFromPoint(3, innerHeight / 2)?.tagName ?? '',
      }
    })
    expect(fade.split(page).length - 1).toBe(2)
    expect(hit).not.toBe('HTML')
  })

  test('the tabs are numbered in order', async ({ app, browser }) => {
    await app.open('/')
    await waitForReact(browser)
    const numbers = await browser.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.mv-tabs .num, .touch-tabs .num')]
        .filter(el => el.offsetParent).map(el => el.innerText.trim()).filter(text => /^[IVX]+$/.test(text)))
    expect(numbers).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'].slice(0, numbers.length))
  })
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

test('the button that applies the search filters can be tapped', async ({ app, browser }) => {
  await app.open('/search')
  await waitForReact(browser)
  if (!await isMobile(browser)) return
  await browser.locator('.mv-scroll').getByRole('button', { name: /Filters/ }).tap()
  const apply = browser.locator('.mfx-foot .apply')
  await expectOnScreen(browser, apply)
  await apply.tap()
  await expect(browser.locator('.mfx-sheet')).toHaveCount(0)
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
    // Before the tap, which scrolls the deck to its button.
    if (mobile) await expectOnScreen(browser, browser.locator('.mv-bar-input'))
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
      await expect(browser.locator('.mv-iconbtn.play')).toBeVisible()
    } else {
      await browser.locator('.vault-main .tbl-play').first().tap()
      await browser.locator('.vault-main .crumbs a').filter({ hasText: /songs/i }).tap()
      await expect(browser).toHaveURL('/songs')
      await expectOnScreen(browser, browser.locator('.vault-player').getByRole('button', { name: 'Pause' }))
    }
  })
})
