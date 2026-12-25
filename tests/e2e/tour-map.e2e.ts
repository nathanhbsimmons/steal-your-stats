import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis, pause, type Web } from './support'

// The tour map reads the on-disk setlist cache at build time, so its data is real (1972 = 86 shows).

async function openTourMap({ app, browser, screen }: Web) {
  await mockAllApis(browser)
  await app.open('/tour-map')
  await expect(screen.getByRole('heading', { name: /On the road, 1972/ })).toBeVisible({ timeout: 15_000 })
}

async function waitForMap(browser: Browser) {
  await expect(browser.locator('.tour-panel')).toBeVisible({ timeout: 20_000 })
}

// Pins have no DOM of their own; once zoomed in, each visible label sits 7px right of its pin.
async function zoomAndFindPin(browser: Browser) {
  // The canvas starts at the default 300×150 and grows to fill the panel once 3D is running.
  await expect.poll(async () => (await browser.locator('canvas').boundingBox())?.width ?? 0, { timeout: 15_000 }).toBeGreaterThan(600)
  const box = (await browser.locator('canvas').boundingBox())!
  await browser.mouse.move(box.x + box.width * 0.83, box.y + box.height * 0.42)
  // How far one wheel step zooms depends on the viewport; slow graphics drop some of them. Keep going until labels appear.
  for (let i = 0; i < 15 && !(await browser.locator('.tour-labels[data-show="true"]').count()); i++) {
    await browser.mouse.wheel(0, -100)
    await pause(600)
  }
  await expect(browser.locator('.tour-labels[data-show="true"]')).toBeAttached()
  await pause(600)
  return browser.evaluate(() => {
    const layer = document.querySelector('.tour-labels')!.getBoundingClientRect()
    const label = [...document.querySelectorAll<HTMLElement>('.tour-label')].find(e => getComputedStyle(e).visibility === 'visible')
    if (!label) return null
    const m = label.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/)!
    return { text: label.textContent, x: layer.left + Number(m[1]) - 7, y: layer.top + Number(m[2]) + label.offsetHeight / 2 }
  })
}

test.describe('Tour map', () => {
  test('loads the 1972 map, stats and show list', async ({ app, browser, screen }) => {
    await openTourMap({ app, browser, screen })
    await waitForMap(browser)
    await expect(browser.locator('.tour-stats')).toContainText('86')
    const view = screen.getByRole('combobox', { name: 'View', exact: false })
    await expect(view).toHaveValue('home')
    await expect(view.getByRole('option')).toHaveText(['North America', 'Whole year', 'Europe · Apr–May'])
    await expect(browser.locator('#tour-shows tbody tr')).toHaveCount(86)
  })

  test('the View menu names a local main area and flies to it', async ({ app, browser, screen }) => {
    await openTourMap({ app, browser, screen })
    await waitForMap(browser)
    await browser.locator('#tour-year').fill('1966')
    const view = screen.getByRole('combobox', { name: 'View', exact: false })
    await expect(view.getByRole('option').first()).toHaveText('Around San Francisco')
    await view.selectOption({ label: 'Whole year' })
    await expect(view).toHaveValue('wide')
    // Changing year goes back to the main area; a year with nothing beyond it has no menu at all.
    await browser.locator('#tour-year').fill('1970')
    await expect(view).toHaveValue('home')
    await browser.locator('#tour-year').fill('1967')
    await expect(view).toHaveCount(0)
  })

  test('a picked view survives a window resize', async ({ app, browser, screen }) => {
    await openTourMap({ app, browser, screen })
    await waitForMap(browser)
    const view = screen.getByRole('combobox', { name: 'View', exact: false })
    await view.selectOption({ label: 'Europe · Apr–May' })
    await browser.setViewport({ width: 1080, height: 620 })
    await pause(300)
    await expect(view).toHaveValue('leg:1')
    // Starting playback hands the camera back to the tour's own shots.
    await screen.getByRole('button', { name: 'Play 1972 tour', exact: false }).click()
    await expect(view).toHaveValue('home')
  })

  test('year slider works from the keyboard', async ({ app, browser, screen }) => {
    await openTourMap({ app, browser, screen })
    await browser.locator('#tour-year').focus()
    await browser.keyboard.press('ArrowRight')
    await expect(screen.getByRole('heading', { name: /On the road, 1973/ })).toBeVisible()
    await expect(browser.locator('#tour-year')).toHaveAttribute('aria-valuetext', /^1973, \d+ shows$/)
  })

  test('Space plays and pauses; stepping announces the stop', async ({ app, browser, screen }) => {
    await openTourMap({ app, browser, screen })
    await waitForMap(browser)
    await browser.locator('body').click({ position: { x: 5, y: 5 } })
    await browser.keyboard.press('Space')
    await expect(screen.getByRole('button', { name: 'Pause tour', exact: false })).toBeVisible()
    await browser.keyboard.press('Space')
    await expect(screen.getByRole('button', { name: 'Resume 1972 tour', exact: false })).toBeVisible()

    await screen.getByRole('button', { name: 'End playback', exact: false }).click()
    await screen.getByRole('button', { name: 'Next stop', exact: false }).click()
    await expect(browser.locator('p.sr-only[aria-live="polite"]')).toHaveText(/^Stop 1 of \d+: .+, Jan \d+$/)
    await expect(browser.locator('.tour-caption')).toContainText('show 1 of 86')
  })

  test('pressing Play brings the whole map into view', async ({ app, browser, screen }) => {
    await openTourMap({ app, browser, screen })
    await waitForMap(browser)
    await browser.locator('#tour-shows').scrollIntoView()
    await expect(browser.locator('.tour-map-box')).not.toBeInViewport({ ratio: 1 })
    await screen.getByRole('button', { name: 'Play 1972 tour', exact: false }).click()
    await expect(browser.locator('.tour-map-box')).toBeInViewport({ ratio: 1 })
  })

  test('reduced motion steps without animating and stops at the end of the year', async ({ app, browser, screen }) => {
    await browser.emulateMedia({ reducedMotion: 'reduce' })
    await openTourMap({ app, browser, screen })
    await waitForMap(browser)
    await browser.locator('#tour-year').fill('1965')
    await expect(screen.getByRole('heading', { name: /On the road, 1965/ })).toBeVisible()
    const speed = screen.getByRole('button', { name: /Playback speed/ })
    while ((await speed.textContent())?.trim() !== '4×') await speed.click()
    await screen.getByRole('button', { name: 'Play 1965 tour', exact: false }).click()
    await expect(screen.getByRole('button', { name: 'Resume 1965 tour', exact: false })).toBeVisible({ timeout: 20_000 })
    await expect(screen.getByRole('heading', { name: /On the road, 1965/ })).toBeVisible()
  })

  test('falls back to the show list without WebGL', async ({ app, browser, screen }) => {
    await browser.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      // @ts-expect-error -- narrowing the overloads is not worth it in a test shim
      HTMLCanvasElement.prototype.getContext = function (type: string, ...rest: unknown[]) {
        if (type === 'webgl' || type === 'webgl2') return null
        return original.call(this, type as '2d', ...(rest as []))
      }
    })
    await openTourMap({ app, browser, screen })
    await expect(screen.getByText('This browser can’t show the 3D map. The table below has every show.', { exact: false })).toBeVisible()
    await expect(browser.locator('canvas')).toHaveCount(0)
    await expect(browser.locator('#tour-shows tbody tr')).toHaveCount(86)
    await browser.locator('#tour-year').fill('1977')
    await expect(screen.getByRole('heading', { name: /On the road, 1977/ })).toBeVisible()
  })

  test('tapping a pin opens a popover whose dates link to show pages', async ({ app, browser, screen }) => {
    await openTourMap({ app, browser, screen })
    await waitForMap(browser)
    const pin = await zoomAndFindPin(browser)
    expect(pin).not.toBeNull()
    await screen.tapAt({ x: pin!.x, y: pin!.y })
    const popover = screen.getByRole('dialog', { name: /^Shows at / })
    await expect(popover).toBeVisible()
    const first = popover.getByRole('listitem').getByRole('link').first()
    const href = await first.getAttribute('href')
    expect(href).toMatch(/^\/show\/1972-\d{2}-\d{2}$/)
    await browser.keyboard.press('Escape')
    await expect(popover).toHaveCount(0)

    await screen.tapAt({ x: pin!.x, y: pin!.y })
    await popover.getByRole('listitem').getByRole('link').first().click()
    await expect(browser).toHaveURL(new RegExp(`${href}$`))
  })

  test('skip link moves past the map to the show list', async ({ app, browser, screen }) => {
    await openTourMap({ app, browser, screen })
    const skip = screen.getByRole('link', { name: 'Skip the map to the list of 1972 shows', exact: false })
    await skip.focus()
    await expect(skip).toBeVisible()
    await skip.press('Enter')
    await expect(browser.locator('#tour-shows')).toBeFocused()
  })
})
