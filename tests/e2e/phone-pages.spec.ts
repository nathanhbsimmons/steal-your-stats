import { test, expect, type Page } from '@playwright/test'

/* The routes MobileShell has no screen for show their ordinary page on a phone. */

const PAGES: Array<[path: string, text: RegExp]> = [
  ['/venues', /Halls and fields/],
  ['/venues/fillmore-east-new-york', /Fillmore East/],
  ['/eras', /The band.s five lives/],
  ['/eras/europe72', /Europe .72/],
  ['/artists', /The lineup, assembled/],
  ['/member/jerry-garcia', /Jerry Garcia/],
  ['/recent', /The play log, by day/],
  ['/tour-map', /On the road/],
  ['/export', /Build your perfect set/],
  ['/no-such-page', /Page not found/],
]

const SCREENS = {
  'small phone': { width: 320, height: 640 },
  phone: { width: 390, height: 844 },
  'Duo one screen': { width: 540, height: 720 },
}

const more = (page: Page) => page.locator('.mv-dock').getByRole('button', { name: 'More' })

for (const [name, viewport] of Object.entries(SCREENS)) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    for (const [path, text] of PAGES) {
      test(`${path} shows its page and fits the screen`, async ({ page }) => {
        await page.goto(path)
        await expect(page.locator('.vault-main').getByText(text).first()).toBeInViewport()
        await expect(page.locator('.mv-dock .mv-tab.active')).toHaveText(/More/)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow).toBeLessThanOrEqual(0)
        // The end of the page clears the tab bar.
        await expect(async () => {
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
          const end = (await page.locator('.vault-main .page-grid').boundingBox())!
          const dock = (await page.locator('.mv-dock').boundingBox())!
          expect(end.y + end.height).toBeLessThanOrEqual(dock.y)
        }).toPass({ timeout: 5000 })
      })
    }

    test('More opens each page, and the other tabs still work', async ({ page }) => {
      await page.goto('/songs')
      for (const [label, path] of [
        ['Recent', '/recent'], ['Band Members', '/artists'], ['Venues', '/venues'],
        ['Tour Map', '/tour-map'], ['Eras', '/eras'], ['Export', '/export'],
      ]) {
        await more(page).tap()
        await page.locator('.mv-more-list').getByRole('link', { name: label }).tap()
        await expect(page).toHaveURL(path)
        await expect(page.locator('.mv-more-list')).toBeHidden()
        await expect(page.locator('.vault-main .page-grid')).toBeVisible()
      }
      await page.locator('.mv-tabs').getByRole('button', { name: 'Songs' }).tap()
      await expect(page).toHaveURL('/songs')
      await expect(page.locator('.mv-scroll')).toBeVisible()
      await expect(page.locator('.vault-page')).toBeHidden()
    })
  })
}

test.describe('on a phone', () => {
  test.use({ viewport: SCREENS.phone, hasTouch: true, isMobile: true })

  test('More closes on Escape and on a tap elsewhere', async ({ page }) => {
    await page.goto('/venues')
    await more(page).tap()
    await expect(page.locator('.mv-more-list')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.mv-more-list')).toBeHidden()
    await expect(more(page)).toBeFocused()
    await more(page).tap()
    await page.locator('.vault-main h2').tap()
    await expect(page.locator('.mv-more-list')).toBeHidden()
  })

  test('the venue filter narrows the list, and a venue opens from it', async ({ page }) => {
    await page.goto('/venues')
    await page.getByRole('textbox', { name: 'Filter venues' }).fill('fillmore east')
    await expect(page.locator('.venues-tbl tbody tr')).toHaveCount(1)
    await page.locator('.venues-tbl').getByRole('link', { name: 'Fillmore East' }).tap()
    await expect(page).toHaveURL('/venues/fillmore-east-new-york')
    await expect(page.locator('.mv-page-head').getByRole('button', { name: 'Go back' })).toBeVisible()
  })

  test('a setlist can be built and reordered without dragging', async ({ page }) => {
    await page.route('**/api/songs?**', r => r.fulfill({ json: { songs: [] } }))
    await page.goto('/export')
    for (const song of ['Bertha', 'Althea']) {
      await page.getByPlaceholder(/China Cat/).fill(song)
      await page.getByRole('button', { name: /anyway/ }).tap()
    }
    const rows = page.locator('.builder-row')
    await expect(rows).toHaveCount(2)
    await page.getByRole('button', { name: 'Move Althea up' }).tap()
    await expect(rows.first()).toContainText('Althea')
  })

  test('the hidden desktop player takes no focus', async ({ page }) => {
    await page.goto('/recent')
    await expect(page.locator('.vault-player')).toBeHidden()
  })
})

test('from 768px the phone header and tabs stay away', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/venues')
  await expect(page.locator('.vault-main h2')).toBeVisible()
  await expect(page.locator('.mv-page-head')).toBeHidden()
  await expect(page.locator('.mv-dock')).toBeHidden()
})
