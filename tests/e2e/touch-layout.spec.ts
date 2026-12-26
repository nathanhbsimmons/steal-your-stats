import { test, expect, type Page } from '@playwright/test'
import { mockArchiveShow, mockArchiveTracks, mockSongFacts, mockVersions, silentAudio } from './mock-data'

/* Issues 8 to 11: layout on touch screens. Emulation has no on-screen keyboard,
   so the keyboard tests shrink only the visual viewport, as phones do. iPhone Duo sizes
   are Safari's, from https://webkit.org/blog/18486/webkit-features-for-safari-27-1/ */

const WIDE = {
  'iPad Mini portrait': { width: 768, height: 1024 },
  'iPad Mini landscape': { width: 1024, height: 768 },
  'iPhone Duo open, landscape': { width: 951, height: 585 },
}
const NARROW = {
  'iPhone Duo open, portrait': { width: 669, height: 867 },
  'iPhone Duo closed, portrait': { width: 382, height: 580 },
  'iPhone Duo closed, landscape': { width: 594, height: 368 },
  'phone portrait': { width: 390, height: 844 },
  // iPhone Pro Max sizes with the browser's bars taken off, measured from screenshots
  'phone landscape, Safari': { width: 956, height: 376 },
  'phone landscape, Brave': { width: 832, height: 351 },
  'phone landscape, Chrome': { width: 832, height: 316 },
  'small phone landscape, Chrome': { width: 667, height: 251 },
}

async function box(page: Page, selector: string) {
  const b = await page.locator(selector).boundingBox()
  expect(b, selector).not.toBeNull()
  return b!
}

/** MobileShell is in the page at every size. Once React has its props, load effects such as autofocus have run. */
async function waitForReact(page: Page) {
  await page.waitForFunction(() => {
    const tab = document.querySelector('.mv-tab')
    return !!tab && Object.keys(tab).some(key => key.startsWith('__reactProps'))
  })
  await page.waitForTimeout(500)
}

async function setKeyboard(page: Page, height: number) {
  await page.evaluate(keyboard => {
    Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - keyboard })
    visualViewport!.dispatchEvent(new Event('resize'))
  }, height)
}

test.use({ hasTouch: true, isMobile: true })

for (const [name, viewport] of Object.entries(WIDE)) {
  test.describe(name, () => {
    test.use({ viewport })

    test('navigation is at the bottom, below the player', async ({ page }) => {
      await page.goto('/songs')
      await expect(page.locator('.spine-wrap')).toBeHidden()
      const nav = await box(page, '.touch-tabs')
      const player = await box(page, '.vault-player')
      expect(Math.round(nav.y + nav.height)).toBe(viewport.height)
      expect(Math.round(player.y + player.height)).toBe(Math.round(nav.y))
      expect(nav.height + player.height).toBeLessThan(viewport.height * 0.3)
    })

    test('nothing scrolls sideways and the page end clears the bars', async ({ page }) => {
      await page.goto('/')
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(0)
      await expect(async () => {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        const footer = await box(page, '.colophon')
        const player = await box(page, '.vault-player')
        expect(footer.y + footer.height).toBeLessThanOrEqual(player.y)
      }).toPass()
    })

    test('page content lines up with the header', async ({ page }) => {
      await page.goto('/show/1977-05-08')
      const band = await box(page, '.top-band')
      const col = await box(page, '.vault-main .page-grid > .col')
      expect(Math.abs(col.x + col.width - band.x - band.width)).toBeLessThanOrEqual(1)
    })

    test('player controls are at least 44px', async ({ page }) => {
      await page.goto('/songs')
      const selectors = ['.bar-input', '.iconbtn >> nth=0', '.iconbtn.play', '.iconbtn >> nth=2', '.toggleq']
      if (viewport.height > 640) selectors.push('.vol-input')
      for (const s of selectors) {
        const b = await box(page, `.vault-player ${s}`)
        expect(b.height, s).toBeGreaterThanOrEqual(44)
        expect(b.width, s).toBeGreaterThanOrEqual(44)
      }
      expect((await box(page, '.vault-player .bar-input')).width).toBeGreaterThan(200)
    })

    test('More reaches the remaining pages', async ({ page }) => {
      await page.goto('/songs')
      const more = page.getByRole('button', { name: 'More' })
      await expect(async () => {
        if (await more.getAttribute('aria-expanded') !== 'true') await more.tap()
        await expect(page.locator('.touch-more')).toBeVisible({ timeout: 500 })
      }).toPass()
      await page.locator('.touch-more').getByRole('link', { name: 'Venues' }).tap()
      await expect(page).toHaveURL(/\/venues$/, { timeout: 15_000 })
      await expect(page.locator('.touch-more')).toBeHidden()
    })
  })
}

for (const [name, viewport] of Object.entries({ ...WIDE, ...NARROW })) {
  test.describe(`search on ${name}`, () => {
    test.use({ viewport })

    test('does not take focus on load, and the bars step aside for the keyboard', async ({ page }) => {
      await page.goto('/search')
      const wide = name in WIDE
      const input = page.locator(wide ? '.vault-main input[type=search]' : '.mv .fx-search input')
      const bar = page.locator(wide ? '.touch-nav' : '.mv-dock')
      await expect(bar).toBeVisible()
      await waitForReact(page)
      await expect(input).not.toBeFocused()

      await input.tap()
      const keyboard = Math.max(160, Math.round(viewport.height * 0.45))
      await setKeyboard(page, keyboard)
      await expect(bar).toBeHidden()
      if (wide) await expect(page.locator('.vault-player')).toBeHidden()
      const field = (await input.boundingBox())!
      expect(field.y).toBeGreaterThanOrEqual(0)
      expect(field.y + field.height).toBeLessThanOrEqual(viewport.height - keyboard)

      await setKeyboard(page, 0)
      await expect(bar).toBeVisible()
    })
  })
}

for (const [name, viewport] of Object.entries(NARROW)) {
  test.describe(`deck on ${name}`, () => {
    test.use({ viewport })
    test('opens at the top with its controls on screen', async ({ page }) => {
      await page.route('**/api/versions**', r => r.fulfill({ json: mockVersions }))
      await page.route('**/api/song-facts**', r => r.fulfill({ json: mockSongFacts }))
      await page.route('**/api/archive/**', r => r.fulfill({ json: r.request().url().includes('song-tracks') ? mockArchiveTracks : mockArchiveShow }))
      await page.route('https://archive.org/**', r => r.fulfill({ body: silentAudio, contentType: 'audio/wav' }))
      await page.goto('/song/Dark%20Star')
      await waitForReact(page)
      const last = page.locator('.mv-version').last().locator('.mv-vbtn').first()
      await last.scrollIntoViewIfNeeded()
      await last.tap()
      await expect(page.locator('.mv-reel')).toBeVisible()
      await expect.poll(() => page.evaluate(() => document.querySelector('.mv-scroll')!.scrollTop)).toBe(0)
      const play = await box(page, '.mv-iconbtn.play')
      const dock = await box(page, '.mv-dock')
      expect(play.y + play.height).toBeLessThanOrEqual(dock.y)
    })
  })
}

test.describe('home page at 768px', () => {
  test.use({ viewport: { width: 768, height: 1024 } })
  test('main column uses the full width', async ({ page }) => {
    await page.goto('/')
    expect((await box(page, '.vault-main .page-grid > .col >> nth=0')).width).toBeGreaterThan(600)
  })
})

test.describe('with a mouse', () => {
  test.use({ hasTouch: false, isMobile: false, viewport: { width: 1280, height: 800 } })
  test('keeps the sidebar and focuses the search box', async ({ page }) => {
    await page.goto('/search')
    await expect(page.locator('.spine-wrap')).toBeVisible()
    await expect(page.locator('.touch-nav')).toBeHidden()
    await expect(page.locator('.vault-main input[type=search]')).toBeFocused()
  })
})
