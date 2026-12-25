import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis, waitForApp } from './support'
import { mockWeather } from './mock-data'

const temperature = (browser: Browser) => browser.locator('.top-band .wx.l')
const label = (browser: Browser) => browser.locator('.top-band .wx.r')

test.describe('Top band — weather', () => {
  test.beforeEach(async ({ browser }) => {
    await mockAllApis(browser)
  })

  test('displays the temperature and the lyric label', async ({ app, browser }) => {
    await app.open('/')
    await expect(temperature(browser)).toHaveText(`${mockWeather.temp}°F`)
    // CSS shows the label in capitals.
    await expect(label(browser)).toHaveText(new RegExp(`^${mockWeather.label}$`, 'i'))
  })

  test('shows an ellipsis while the weather is loading', async ({ app, browser }) => {
    await browser.route('**/api/weather**', async route => {
      await new Promise(r => setTimeout(r, 3000))
      await route.fulfill({ json: mockWeather })
    })
    await app.open('/')
    await expect(temperature(browser)).toHaveText('…')
    await expect(temperature(browser)).toHaveText(`${mockWeather.temp}°F`)
  })

  test('shows nothing when the weather API returns an error', async ({ app, browser }) => {
    await browser.route('**/api/weather**', r => r.fulfill({ status: 503, json: { temp: null, code: null, label: null } }))
    await app.open('/')
    await expect(temperature(browser)).toHaveText('')
    await expect(label(browser)).toHaveText('')
  })
})

test.describe('Sidebar search', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/')
    await waitForApp(browser)
  })

  test('⌘K focuses the search box', async ({ browser, screen }) => {
    await browser.keyboard.press('Meta+k')
    await expect(screen.getByRole('textbox', { name: 'Search songs, shows, venues' })).toBeFocused()
  })

  test('Enter opens /search with the typed query', async ({ browser, screen }) => {
    const input = screen.getByRole('textbox', { name: 'Search songs, shows, venues' })
    await input.fill('Dark Star')
    await input.press('Enter')
    await expect(browser).toHaveURL(/\/search\?q=Dark/)
  })
})
