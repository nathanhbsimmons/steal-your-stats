import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis } from '../support'
import { PHONE_LAYOUT } from '../../../lib/phone-layout'

// Pages that a phone reaches through the More tab. Their layout is checked in
// layout.e2e.ts. Wider screens in e2e.devices.config.ts have other navigation.

const wide = (browser: Browser) => browser.evaluate(query => !matchMedia(query).matches, PHONE_LAYOUT)

async function waitForReact(browser: Browser) {
  await expect.poll(() => browser.evaluate(() => {
    const tab = document.querySelector('.mv-tab')
    return !!tab && Object.keys(tab).some(key => key.startsWith('__reactProps'))
  }), { timeout: 15_000 }).toBe(true)
}

test.beforeEach(async ({ browser }) => { await mockAllApis(browser) })

test('More opens each page, and the other tabs still work', async ({ app, browser }) => {
  await app.open('/songs')
  await waitForReact(browser)
  if (await wide(browser)) {
    await expect(browser.locator('.mv-dock')).toBeHidden()
    return
  }
  const dock = browser.locator('.mv-dock')
  for (const [label, path] of [
    ['Recent', '/recent'], ['Band Members', '/artists'], ['Venues', '/venues'],
    ['Tour Map', '/tour-map'], ['Eras', '/eras'], ['Export', '/export'],
  ]) {
    await dock.getByRole('button', { name: 'More' }).tap()
    await dock.getByRole('link', { name: label }).tap()
    await expect(browser).toHaveURL(path)
    await expect(browser.locator('.mv-more-list')).toHaveCount(0)
    await expect(browser.locator('.vault-main .page-grid')).toBeVisible()
  }
  await dock.getByRole('button', { name: /Songs/ }).tap()
  await expect(browser).toHaveURL('/songs')
  await expect(browser.locator('.mv-scroll')).toBeVisible()
  await expect(browser.locator('.vault-page')).toBeHidden()
})

test('More closes on Escape and on a tap elsewhere', async ({ app, browser }) => {
  await app.open('/venues')
  await waitForReact(browser)
  if (await wide(browser)) return
  const more = browser.locator('.mv-dock').getByRole('button', { name: 'More' })
  const list = browser.locator('.mv-more-list')
  await more.tap()
  await expect(list).toBeVisible()
  await browser.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await more.tap()
  await expect(list).toBeVisible()
  await browser.locator('.vault-main h2').first().tap()
  await expect(list).toHaveCount(0)
})

test('the venue filter narrows the list, and a venue opens from it', async ({ app, browser, screen }) => {
  await app.open('/venues')
  await waitForReact(browser)
  await screen.getByRole('textbox', { name: 'Filter venues' }).fill('fillmore east')
  await expect(browser.locator('.venues-tbl tbody tr')).toHaveCount(1)
  await browser.locator('.venues-tbl').getByRole('link', { name: 'Fillmore East' }).tap()
  await expect(browser).toHaveURL('/venues/fillmore-east-new-york')
})

test('a setlist can be built and reordered without dragging', async ({ app, browser, screen }) => {
  await app.open('/export')
  await waitForReact(browser)
  for (const song of ['Bertha', 'Althea']) {
    await screen.getByPlaceholder(/China Cat/).fill(song)
    await screen.getByRole('button', { name: /anyway/ }).tap()
  }
  const rows = browser.locator('.builder-row')
  await expect(rows).toHaveCount(2)
  await screen.getByRole('button', { name: 'Move Althea up' }).tap()
  await expect(rows.first()).toContainText('Althea')
  // Room for a title, beside the row's buttons.
  expect(await browser.evaluate(() =>
    document.querySelector('.builder-row .builder-move')!.nextElementSibling!.getBoundingClientRect().width,
  )).toBeGreaterThan(100)
})

test('the tour map leaves page to scroll by, and its buttons are clear of back-to-top', async ({ app, browser }) => {
  await app.open('/tour-map')
  await waitForReact(browser)
  if (await wide(browser)) return
  // A browser without WebGL gets a note in place of the map, so there is nothing to scroll past.
  if (!await browser.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))) {
    await expect(browser.locator('.tour-map-fallback')).toContainText('can’t show the 3D map')
    return
  }
  await expect(browser.locator('.tour-map-box .tour-play')).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => browser.evaluate(() => {
    // To the end first: on a short page the map alone is not far enough down for back-to-top to show.
    scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
    return !!document.querySelector('.mv-back-to-top')
  })).toBe(true)
  // Measured at once, while back-to-top still shows.
  const { page, overlap } = await browser.evaluate(() => {
    document.querySelector('.tour-map-box')!.scrollIntoView({ block: 'start', behavior: 'instant' })
    const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
    const play = rect('.tour-play')
    const up = rect('.mv-back-to-top')
    return {
      // The map takes every drag, so this strip under it is what scrolls the page.
      page: rect('.mv-dock').top - rect('.tour-map-box').bottom,
      overlap: play.right > up.left && play.left < up.right && play.bottom > up.top && play.top < up.bottom,
    }
  })
  expect(page).toBeGreaterThan(40)
  expect(overlap).toBe(false)
})

test('a member portrait is not cropped to a strip', async ({ app, browser }) => {
  await app.open('/member/jerry-garcia')
  await waitForReact(browser)
  await expect(browser.locator('.portrait-lg')).toBeVisible()
  expect(await browser.evaluate(() => {
    const box = document.querySelector('.portrait-lg')!.getBoundingClientRect()
    return box.width / box.height
  })).toBeLessThan(1.6)
})
