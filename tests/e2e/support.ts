import type { App, Screen } from 'e2e'
import { expect } from 'e2e'
import { test, type Browser } from '@e2e-dev/web'
import {
  mockArchiveShow, mockArchiveTracks, mockEraShows, mockEraTopSongs, mockMemberShows, mockNoSongResults, mockOnThisDay, mockPositionFacts,
  mockShowDetail, mockShowOfTheDay, mockSongFacts, mockStats, mockStatsSummary, mockVenueShows,
  mockVenueSongs, mockVenues, mockVersions, mockWeather, silentAudio,
} from './mock-data'

export { test }

/** The fixtures a page helper needs. Pass the ones the test already has. */
export interface Web {
  app: App
  browser: Browser
  screen: Screen
}

/**
 * Answers the app's client-side API calls with fixed data and starts recording page errors.
 * Call it before `app.open()`. The newest matching route wins, so a test overrides one
 * endpoint by calling `browser.route()` after this.
 */
export async function mockAllApis(browser: Browser) {
  await recordPageErrors(browser)
  // General routes first, their sub-paths after.
  await browser.route('**/api/stats**',                   r => r.fulfill({ json: mockStats }))
  await browser.route('**/api/venues**',                  r => r.fulfill({ json: mockVenues }))
  await browser.route('**/api/songs**',                   r => r.fulfill({ json: mockNoSongResults }))
  await browser.route('**/api/show**',                    r => r.fulfill({ json: mockShowDetail }))
  await browser.route('**/api/on-this-day**',             r => r.fulfill({ json: mockOnThisDay }))
  await browser.route('**/api/weather**',                 r => r.fulfill({ json: mockWeather }))
  await browser.route('**/api/song-facts**',              r => r.fulfill({ json: mockSongFacts }))
  await browser.route('**/api/position-facts**',          r => r.fulfill({ json: mockPositionFacts }))
  await browser.route('**/api/versions**',                r => r.fulfill({ json: mockVersions }))
  await browser.route('**/api/member-shows**',            r => r.fulfill({ json: mockMemberShows }))
  await browser.route('**/api/shows**',                   r =>
    r.fulfill({ json: r.request.url.includes('topSongs=1') ? mockEraTopSongs : mockEraShows }))
  await browser.route('**/api/show-of-the-day**',         r => r.fulfill({ json: mockShowOfTheDay }))
  await browser.route('**/api/stats/summary**',           r => r.fulfill({ json: mockStatsSummary }))
  await browser.route('**/api/venues/songs**',            r => r.fulfill({ json: mockVenueSongs }))
  await browser.route('**/api/search/shows-with-songs**', r => r.fulfill({ json: { shows: [] } }))
  await browser.route('**/api/shows/by-venue**',          r => r.fulfill({ json: mockVenueShows }))
  await browser.route('**/api/archive/resolve-show**',    r => r.fulfill({ json: mockArchiveShow }))
  await browser.route('**/api/archive/song-tracks**',     r => r.fulfill({ json: mockArchiveTracks }))
  await browser.route('https://archive.org/download/**',  r => {
    // Chromium only lets a page seek in audio that is served in ranges.
    const start = Number(r.request.headers.range?.match(/\d+/)?.[0] ?? 0)
    return r.fulfill({
      status: 206,
      body: silentAudio.subarray(start),
      contentType: 'audio/wav',
      headers: {
        'accept-ranges': 'bytes',
        'content-range': `bytes ${start}-${silentAudio.length - 1}/${silentAudio.length}`,
      },
    })
  })
}

/** Keeps uncaught errors on `window`, since e2e has no `pageerror` event. */
export async function recordPageErrors(browser: Browser) {
  await browser.addInitScript(() => {
    const errors: string[] = []
    Object.assign(window, { __pageErrors: errors })
    window.addEventListener('error', e => { if (e.error) errors.push(String(e.error?.message ?? e.message)) })
    window.addEventListener('unhandledrejection', e => { errors.push(String(e.reason?.message ?? e.reason)) })
  })
}

/** Gives late effects time to run, then checks that nothing threw since the page opened. */
export async function expectNoPageErrors(browser: Browser) {
  await pause(1500)
  expect(await browser.evaluate(() => (window as unknown as { __pageErrors: string[] }).__pageErrors)).toEqual([])
}

/**
 * Waits until React runs the page. Key presses and scripted events before that are lost.
 * The weather comes from a browser-side call, so its text shows that effects have run.
 */
export async function waitForApp(browser: Browser) {
  await expect(browser.locator('.top-band .wx.l')).toHaveText(`${mockWeather.temp}°F`, { timeout: 15_000 })
}

/** For timers and animations with no state on screen to wait for. Prefer an assertion. */
export const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
