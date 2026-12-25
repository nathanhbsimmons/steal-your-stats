import { expect } from 'e2e'
import { test, mockAllApis } from './support'

test.beforeEach(async ({ browser }) => {
  await mockAllApis(browser)
})

const chapters = [
  ['Search', '/search', /at your fingertips/],
  ['Songs', '/songs', /catalog, indexed/],
  ['Recent', '/recent', null],
  ['Band Members', '/artists', null],
  ['Venues', '/venues', /Halls and fields/],
  ['Shows', '/shows', null],
  ['Tour Map', '/tour-map', /On the road/],
  ['Eras', '/eras', /five lives/i],
  ['Stats', '/stats', /big numbers/],
  ['Export', '/export', null],
] as const

test.describe('Navigation', () => {
  test('home page has the site name and the chapter list', async ({ app, browser, screen }) => {
    await app.open('/')
    const spine = screen.getByRole('complementary', { name: 'Chapter navigation' })
    await expect(spine.getByRole('link', { name: 'Steal Your Stats — home' })).toBeVisible()
    await expect(browser.locator('.spine-list a')).toHaveCount(chapters.length + 1)
  })

  for (const [name, path, heading] of chapters) {
    test(`the ${name} chapter opens ${path}`, async ({ app, browser, screen }) => {
      await app.open('/')
      await browser.locator('.spine-list a').filter({ hasText: name }).click()
      await expect(browser).toHaveURL(path)
      await expect(browser.locator('.spine-list a.active')).toContainText(name)
      if (heading) await expect(screen.getByRole('heading', { name: heading, visible: true }).first()).toBeVisible()
    })
  }

  test('the site name returns home from another page', async ({ app, browser, screen }) => {
    await app.open('/search')
    await screen.getByRole('link', { name: 'Steal Your Stats — home' }).click()
    await expect(browser).toHaveURL('/')
  })
})
