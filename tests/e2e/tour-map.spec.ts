import { test, expect, Page } from '@playwright/test'
import { mockAllApis } from './fixtures'

// The tour map reads the on-disk setlist cache at build time, so its data is real (1972 = 86 shows).

async function openTourMap(page: Page) {
  await mockAllApis(page)
  await page.goto('/tour-map')
  await expect(page.getByRole('heading', { name: /On the road, 1972/ })).toBeVisible({ timeout: 15_000 })
}

async function waitForMap(page: Page) {
  await expect(page.locator('.tour-panel')).toBeVisible({ timeout: 20_000 })
}

// Pins have no DOM of their own; once zoomed in, each visible label sits 7px right of its pin.
async function zoomAndFindPin(page: Page) {
  const box = (await page.locator('canvas').boundingBox())!
  await page.mouse.move(box.x + box.width * 0.83, box.y + box.height * 0.42)
  // How far one wheel step zooms depends on the viewport; keep going until labels appear.
  for (let i = 0; i < 6 && !(await page.locator('.tour-labels[data-show="true"]').count()); i++) {
    await page.mouse.wheel(0, -100)
    await page.waitForTimeout(600)
  }
  await expect(page.locator('.tour-labels[data-show="true"]')).toBeAttached()
  await page.waitForTimeout(600)
  return page.evaluate(() => {
    const layer = document.querySelector('.tour-labels')!.getBoundingClientRect()
    const label = [...document.querySelectorAll<HTMLElement>('.tour-label')].find(e => getComputedStyle(e).visibility === 'visible')
    if (!label) return null
    const m = label.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/)!
    return { text: label.textContent, x: layer.left + Number(m[1]) - 7, y: layer.top + Number(m[2]) + label.offsetHeight / 2 }
  })
}

test.describe('Tour map', () => {
  test('loads the 1972 map, stats and show list', async ({ page }) => {
    await openTourMap(page)
    await waitForMap(page)
    await expect(page.locator('.tour-stats')).toContainText('86')
    const view = page.getByRole('combobox', { name: 'View' })
    await expect(view).toHaveValue('home')
    await expect(view.locator('option')).toHaveText(['North America', 'Whole year', 'Europe · Apr–May'])
    await expect(page.locator('#tour-shows tbody tr')).toHaveCount(86)
  })

  test('the View menu names a local main area and flies to it', async ({ page }) => {
    await openTourMap(page)
    await waitForMap(page)
    await page.locator('#tour-year').fill('1966')
    const view = page.getByRole('combobox', { name: 'View' })
    await expect(view.locator('option').first()).toHaveText('Around San Francisco')
    await view.selectOption({ label: 'Whole year' })
    await expect(view).toHaveValue('wide')
    // Changing year goes back to the main area; a year with nothing beyond it has no menu at all.
    await page.locator('#tour-year').fill('1970')
    await expect(view).toHaveValue('home')
    await page.locator('#tour-year').fill('1967')
    await expect(view).toHaveCount(0)
  })

  test('a picked view survives a window resize', async ({ page }) => {
    await openTourMap(page)
    await waitForMap(page)
    const view = page.getByRole('combobox', { name: 'View' })
    await view.selectOption({ label: 'Europe · Apr–May' })
    const size = page.viewportSize()!
    await page.setViewportSize({ width: size.width - 200, height: size.height - 100 })
    await page.waitForTimeout(300)
    await expect(view).toHaveValue('leg:1')
    // Starting playback hands the camera back to the tour's own shots.
    await page.getByRole('button', { name: 'Play 1972 tour' }).click()
    await expect(view).toHaveValue('home')
  })

  test('year slider works from the keyboard', async ({ page }) => {
    await openTourMap(page)
    await page.locator('#tour-year').focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('heading', { name: /On the road, 1973/ })).toBeVisible()
    await expect(page.locator('#tour-year')).toHaveAttribute('aria-valuetext', /^1973, \d+ shows$/)
  })

  test('Space plays and pauses; stepping announces the stop', async ({ page }) => {
    await openTourMap(page)
    await waitForMap(page)
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('Space')
    await expect(page.getByRole('button', { name: 'Pause tour' })).toBeVisible()
    await page.keyboard.press('Space')
    await expect(page.getByRole('button', { name: 'Resume 1972 tour' })).toBeVisible()

    await page.getByRole('button', { name: 'End playback' }).click()
    await page.getByRole('button', { name: 'Next stop' }).click()
    await expect(page.locator('p.sr-only[aria-live="polite"]')).toHaveText(/^Stop 1 of \d+: .+, Jan \d+$/)
    await expect(page.locator('.tour-caption')).toContainText('show 1 of 86')
  })

  test('pressing Play brings the whole map into view', async ({ page }) => {
    await openTourMap(page)
    await waitForMap(page)
    await page.locator('#tour-shows').scrollIntoViewIfNeeded()
    await expect(page.locator('.tour-map-box')).not.toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: 'Play 1972 tour' }).click()
    await expect(page.locator('.tour-map-box')).toBeInViewport({ ratio: 1 })
  })

  test('reduced motion steps without animating and stops at the end of the year', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openTourMap(page)
    await waitForMap(page)
    await page.locator('#tour-year').fill('1965')
    await expect(page.getByRole('heading', { name: /On the road, 1965/ })).toBeVisible()
    const speed = page.getByRole('button', { name: /Playback speed/ })
    while ((await speed.innerText()).trim() !== '4×') await speed.click()
    await page.getByRole('button', { name: 'Play 1965 tour' }).click()
    await expect(page.getByRole('button', { name: 'Resume 1965 tour' })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('heading', { name: /On the road, 1965/ })).toBeVisible()
  })

  test('falls back to the show list without WebGL', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      // @ts-expect-error -- narrowing the overloads is not worth it in a test shim
      HTMLCanvasElement.prototype.getContext = function (type: string, ...rest: unknown[]) {
        if (type === 'webgl' || type === 'webgl2') return null
        return original.call(this, type as '2d', ...(rest as []))
      }
    })
    await openTourMap(page)
    await expect(page.getByText('This browser can’t show the 3D map. The table below has every show.')).toBeVisible()
    await expect(page.locator('canvas')).toHaveCount(0)
    await expect(page.locator('#tour-shows tbody tr')).toHaveCount(86)
    await page.locator('#tour-year').fill('1977')
    await expect(page.getByRole('heading', { name: /On the road, 1977/ })).toBeVisible()
  })

  test('tapping a pin opens a popover whose dates link to show pages', async ({ page }) => {
    await openTourMap(page)
    await waitForMap(page)
    const pin = await zoomAndFindPin(page)
    expect(pin).not.toBeNull()
    await page.mouse.click(pin!.x, pin!.y)
    const popover = page.getByRole('dialog', { name: /^Shows at / })
    await expect(popover).toBeVisible()
    const first = popover.locator('ol a').first()
    const href = await first.getAttribute('href')
    expect(href).toMatch(/^\/show\/1972-\d{2}-\d{2}$/)
    await page.keyboard.press('Escape')
    await expect(popover).toHaveCount(0)

    await page.mouse.click(pin!.x, pin!.y)
    await popover.locator('ol a').first().click()
    await expect(page).toHaveURL(new RegExp(`${href}$`))
  })

  test('skip link moves past the map to the show list', async ({ page }) => {
    await openTourMap(page)
    const skip = page.getByRole('link', { name: 'Skip the map to the list of 1972 shows' })
    await skip.focus()
    await expect(skip).toBeVisible()
    await skip.press('Enter')
    await expect(page.locator('#tour-shows')).toBeFocused()
  })
})
