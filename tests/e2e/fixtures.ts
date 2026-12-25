import { Page } from '@playwright/test'
import {
  mockEraShows, mockEraTopSongs, mockMemberShows, mockNoSongResults, mockOnThisDay, mockPositionFacts,
  mockShowDetail, mockShowOfTheDay, mockSongFacts, mockStats, mockStatsSummary, mockVenueShows,
  mockVenueSongs, mockVenues, mockVersions, mockWeather,
} from './mock-data'

export * from './mock-data'

// ── Route setup helpers ──────────────────────────────────────────────────────

export async function mockAllApis(page: Page) {
  // Register general routes FIRST, specific sub-paths LAST.
  // In Playwright, last-registered route wins when multiple patterns match.
  await page.route('**/api/stats**',                   r => r.fulfill({ json: mockStats }))
  await page.route('**/api/venues**',                  r => r.fulfill({ json: mockVenues }))
  await page.route('**/api/songs**',                   r => r.fulfill({ json: mockNoSongResults }))
  await page.route('**/api/show**',                    r => r.fulfill({ json: mockShowDetail }))
  await page.route('**/api/on-this-day**',             r => r.fulfill({ json: mockOnThisDay }))
  await page.route('**/api/weather**',                 r => r.fulfill({ json: mockWeather }))
  await page.route('**/api/song-facts**',              r => r.fulfill({ json: mockSongFacts }))
  await page.route('**/api/position-facts**',          r => r.fulfill({ json: mockPositionFacts }))
  await page.route('**/api/versions**',                r => r.fulfill({ json: mockVersions }))
  await page.route('**/api/member-shows**',            r => r.fulfill({ json: mockMemberShows }))
  await page.route('**/api/shows**',                   r => {
    const url = r.request().url()
    if (url.includes('topSongs=1')) return r.fulfill({ json: mockEraTopSongs })
    return r.fulfill({ json: mockEraShows })
  })
  // These must come AFTER their parent patterns (last-registered = highest priority):
  await page.route('**/api/show-of-the-day**',         r => r.fulfill({ json: mockShowOfTheDay }))
  await page.route('**/api/stats/summary**',           r => r.fulfill({ json: mockStatsSummary }))
  await page.route('**/api/venues/songs**',            r => r.fulfill({ json: mockVenueSongs }))
  await page.route('**/api/search/shows-with-songs**', r => r.fulfill({ json: { shows: [] } }))
  await page.route('**/api/shows/by-venue**',          r => r.fulfill({ json: mockVenueShows }))
}
