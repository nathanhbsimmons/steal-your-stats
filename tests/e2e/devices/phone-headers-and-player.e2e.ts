import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis } from '../support'

// Runs on every screen in e2e.devices.config.ts, upright and sideways. What a screen should show
// follows from its navigation: the phone layout has the dock, a tablet the touch bar.

const isPhoneLayout = (browser: Browser) =>
  browser.evaluate(() => document.querySelector('.mv-dock')!.getBoundingClientRect().height > 0)

async function open(app: { open(path: string): Promise<unknown> }, browser: Browser, path: string) {
  await app.open(path)
  await expect.poll(() => browser.evaluate(() => {
    const tab = document.querySelector('.mv-tab')
    return !!tab && Object.keys(tab).some(key => key.startsWith('__reactProps'))
  }), { timeout: 15_000 }).toBe(true)
}

/** Starts a track, which every later page restores in its player. */
async function playSomething(app: { open(path: string): Promise<unknown> }, browser: Browser) {
  await open(app, browser, '/song/Dark%20Star')
  const phone = await isPhoneLayout(browser)
  await browser.locator(phone ? '.mv-version .mv-vbtn' : '.vault-main .tbl-play').first().tap()
  await expect.poll(() => browser.evaluate(() =>
    localStorage.getItem('steal-your-stats-audio-current-track') ?? '')).toContain('Dark Star')
  // On an upright phone this also goes to the deck, which would interrupt the next page if it came late.
  if (phone && await browser.locator('.mv-deck-pop').count() === 0) await expect(browser).toHaveURL('/')
}

const indexPages = [
  ['/venues', '.filter-input'], ['/eras', '.timeline'], ['/artists', '.section-head'],
  ['/tour-map', '.tour-stats'], ['/export', '.export-tabs'], ['/recent', '.col > div:not(.page-head)'],
]
const detailPages = [
  ['/eras/europe72', '.page-head h2'], ['/venues/fillmore-east-new-york', '.page-head h2'],
  ['/member/jerry-garcia', '.member-hero h2'],
]

test.beforeEach(async ({ browser }) => { await mockAllApis(browser) })

test.describe('Page headers', () => {
  for (const [path, content] of indexPages) {
    test(`${path} starts with its content on a phone and keeps its heading on a tablet`, async ({ app, browser }) => {
      await open(app, browser, path)
      const phone = await isPhoneLayout(browser)
      await expect(browser.locator(`.vault-main ${content}`).first()).toBeVisible()
      const { gap, heading, strip } = await browser.evaluate(selector => {
        const rect = (s: string) => document.querySelector(`.vault-main ${s}`)!.getBoundingClientRect()
        return {
          gap: rect(selector).top - rect('.mv-chapter').bottom,
          // The clipped heading is 1px, for screen readers only.
          heading: Math.min(rect('h2').height, document.querySelector('.vault-main h2')!.parentElement!.clientWidth),
          strip: rect('.mv-chapter').height,
        }
      }, content)
      if (phone) {
        expect(strip).toBeGreaterThan(0)
        expect(gap).toBeGreaterThanOrEqual(0)
        expect(gap).toBeLessThan(40)
      } else {
        expect(strip).toBe(0)
        expect(heading).toBeGreaterThan(24)
      }
    })
  }

  for (const [path, title] of detailPages) {
    test(`${path} has its title near the top`, async ({ app, browser }) => {
      await open(app, browser, path)
      const phone = await isPhoneLayout(browser)
      await expect(browser.locator(`.vault-main ${title}`)).toBeVisible()
      const box = await browser.evaluate(selector => {
        const { top, bottom } = document.querySelector(`.vault-main ${selector}`)!.getBoundingClientRect()
        return { gap: top - document.querySelector('.mv-page-head .mv-chapter')!.getBoundingClientRect().bottom, bottom, height: innerHeight }
      }, title)
      expect(box.bottom).toBeLessThan(box.height)
      if (phone) expect(box.gap).toBeLessThan(70)
    })
  }
})

test.describe('Player bar', () => {
  test('the song title has the space at the left edge', async ({ app, browser }) => {
    await playSomething(app, browser)
    await open(app, browser, '/venues')
    if (!await isPhoneLayout(browser)) {
      await expect(browser.locator('.vault-player .now .title')).toContainText('Dark Star')
      return
    }
    await expect(browser.locator('.mv-mini .title')).toContainText('Dark Star')
    const { fromEdge, fontSize } = await browser.evaluate(() => {
      const title = document.querySelector('.mv-mini .title')!
      return {
        fromEdge: title.getBoundingClientRect().left - document.querySelector('.mv-mini')!.getBoundingClientRect().left
          - parseFloat(getComputedStyle(document.querySelector('.mv-mini')!).paddingLeft),
        fontSize: parseFloat(getComputedStyle(title).fontSize),
      }
    })
    expect(fromEdge).toBeLessThan(1)
    expect(fontSize).toBeGreaterThan(14.5)
  })

  test('nothing shows through the open More menu', async ({ app, browser }) => {
    await playSomething(app, browser)
    await open(app, browser, '/venues')
    const [bar, menu] = await isPhoneLayout(browser) ? ['.mv-dock', '.mv-more-list'] : ['.touch-nav', '.touch-more']
    await browser.locator(bar).getByRole('button', { name: 'More' }).tap()
    await expect(browser.locator(menu)).toBeVisible()
    // What is on top at points 6px apart; a pseudo-element counts as its element. Firefox shows the
    // list's scrollbar for a moment as it opens, and reports it as <html>.
    await expect.poll(() => browser.evaluate(selector => {
      const list = document.querySelector(selector)!
      const { left, top, right, bottom } = list.getBoundingClientRect()
      const through = new Set<string>()
      for (let y = top + 4; y < Math.min(bottom, innerHeight) - 4; y += 6) {
        for (let x = left + 4; x < right - 4; x += 6) {
          const hit = document.elementFromPoint(x, y)
          if (hit && !list.contains(hit)) through.add(hit.className.toString())
        }
      }
      return [...through]
    }, menu)).toEqual([])
  })
})

test.describe('Eras timeline', () => {
  /** Whether the era's card is in view, clear of every bar, and back-to-top is off its link. */
  const cardInView = (browser: Browser, name: string) => browser.evaluate(label => {
    const el = [...document.querySelectorAll('.era-card')].find(c => c.textContent!.includes(label))!
    const card = el.getBoundingClientRect()
    const link = el.querySelector('.explore')!.getBoundingClientRect()
    const up = document.querySelector('.mv-back-to-top')?.getBoundingClientRect()
    const strip = document.querySelector('.mv-page-head .mv-chapter')!.getBoundingClientRect()
    // On a phone the desktop player is still laid out, unseen, behind the dock.
    const dock = document.querySelector('.mv-dock')!.getBoundingClientRect()
    const bars = dock.height > 0 ? [dock.top] : [...document.querySelectorAll('.vault-player, .touch-nav')]
      .map(bar => bar.getBoundingClientRect()).filter(bar => bar.height > 0).map(bar => bar.top)
    const covered = !!up && up.height > 0
      && link.right > up.left && link.left < up.right && link.bottom > up.top && link.top < up.bottom
    return !covered && card.top >= Math.max(0, strip.height && strip.bottom) - 1 && card.bottom <= Math.min(innerHeight, ...bars)
  }, name)

  test('tapping each block brings its era into view', async ({ app, browser, screen }) => {
    await playSomething(app, browser)
    await open(app, browser, '/eras')
    for (const [block, name] of [
      ['.vince', 'Final Tours'], ['.brent', 'Brent Years'], ['.keith', 'Hiatus & Return'],
      ['.pigpen', "Europe '72"], ['.primal', 'Primal Dead'],
    ]) {
      await browser.evaluate(() => { scrollTo({ top: 0, behavior: 'instant' }); return true })
      await browser.locator(`.timeline .seg${block}`).tap()
      await expect(screen.getByRole('heading', { name: `Focus · ${name}` })).toHaveCount(1)
      await expect.poll(() => cardInView(browser, name)).toBe(true)
    }
  })

  test('a link to an era opens with it in view', async ({ app, browser, screen }) => {
    await playSomething(app, browser)
    await open(app, browser, '/eras?focus=final')
    await expect(screen.getByRole('heading', { name: 'Focus · Final Tours' })).toHaveCount(1)
    await expect.poll(() => cardInView(browser, 'Final Tours')).toBe(true)
  })
})
