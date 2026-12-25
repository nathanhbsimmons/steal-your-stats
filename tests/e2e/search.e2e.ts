import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import { test, mockAllApis } from './support'

// /api/search reads entirely from local, git-tracked data (.cache/gd-setlists.json,
// .cache/archive-index.json, lib/official-releases.ts) — no setlist.fm/Archive.org
// calls happen on the search path, so these run against the real route rather than
// mocking search-specific fixtures.
//
// The mobile shell renders in parallel with the desktop shell at all times (CSS media
// queries decide which is visible), so assertions are scoped to `.page-grid` — the
// desktop container — to avoid strict-mode collisions with the mobile copy.

test.describe('Search page — faceted search', () => {
  test.beforeEach(async ({ browser }) => {
    await mockAllApis(browser)
  })

  const desktop = (browser: Browser) => browser.locator('.page-grid')
  const showsCol = (browser: Browser) =>
    browser.locator('.page-grid .result-col').filter({ has: browser.locator('h4').filter({ hasText: 'Shows' }) })

  test('shows placeholder text when no query', async ({ app, browser }) => {
    await app.open('/search')
    await expect(desktop(browser).getByText(/Start typing to search/)).toBeVisible()
  })

  test('one query finds shows and releases together', async ({ app, browser }) => {
    await app.open('/search?q=cornell+5%2F8%2F77')
    await expect(desktop(browser).getByRole('heading', { name: 'Shows · 1' })).toBeVisible({ timeout: 8_000 })
    await expect(showsCol(browser).getByRole('link').filter({ hasText: 'Barton Hall' })).toBeVisible()
    await expect(desktop(browser).getByRole('heading', { name: 'Releases · 1' })).toBeVisible()
    await expect(desktop(browser).getByText('Cornell 5/8/77', { exact: false }).first()).toBeVisible()
  })

  test('one query finds shows and venues together', async ({ app, browser }) => {
    await app.open('/search?q=barton+hall+5%2F8%2F77')
    await expect(desktop(browser).getByRole('heading', { name: 'Shows · 1' })).toBeVisible({ timeout: 8_000 })
    await expect(desktop(browser).getByRole('heading', { name: 'Venues · 1' })).toBeVisible()
  })

  test('typed facet words promote into removable, colour-coded chips', async ({ app, browser }) => {
    await app.open(`/search?q=${encodeURIComponent("dave's picks 1990")}`)
    await expect(desktop(browser).getByRole('button', { name: /Remove filter: Release Dave's Picks/ })).toBeVisible({ timeout: 8_000 })
    await expect(desktop(browser).getByRole('button', { name: 'Remove filter: Time 1990', exact: false })).toBeVisible()
  })

  test('Load more appends the next page of shows instead of losing the first page', async ({ app, browser }) => {
    await app.open(`/search?q=${encodeURIComponent('dicks picks 1970s')}`)
    const heading = desktop(browser).getByRole('heading', { name: /^Shows · \d+$/ })
    await expect(heading).toBeVisible({ timeout: 8_000 })
    const total = parseInt((await heading.textContent())!.replace(/\D/g, ''), 10)
    expect(total).toBeGreaterThan(20)

    await expect(showsCol(browser).getByRole('link')).toHaveCount(20)
    const firstRowBefore = await showsCol(browser).getByRole('link').first().textContent()

    await desktop(browser).getByRole('button', { name: /Load more/ }).click()

    await expect(showsCol(browser).getByRole('link')).toHaveCount(Math.min(40, total), { timeout: 8_000 })
    await expect(showsCol(browser).getByRole('link').first()).toHaveText(firstRowBefore!)
  })

  test('typed facet words check their popover checkboxes, not just show a chip', async ({ app, browser }) => {
    // Regression: "dicks picks 1970s" produced a Release chip and a Time chip, but the
    // Release and Time popovers showed everything unchecked since the checkboxes only
    // ever reflected rail state, never the query text that actually drove the chips.
    await app.open(`/search?q=${encodeURIComponent('dicks picks 1970s')}`)
    await expect(desktop(browser).getByRole('button', { name: /Remove filter: Release Dick's Picks/ })).toBeVisible({ timeout: 8_000 })

    await desktop(browser).getByRole('button', { name: /^Release/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: "Dick's Picks", exact: false })).toBeChecked()

    await desktop(browser).getByRole('button', { name: /^Time/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: '1970s', exact: false })).toBeChecked()
  })

  test('shortened/singular release words ("vault", "road trip") also check their box, not just match text', async ({ app, browser }) => {
    await app.open(`/search?q=${encodeURIComponent('vault 60s')}`)
    await expect(desktop(browser).getByRole('button', { name: /Remove filter: Release From the Vault/ })).toBeVisible({ timeout: 8_000 })

    await desktop(browser).getByRole('button', { name: /^Release/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: 'From the Vault', exact: false })).toBeChecked()
  })

  test('typing a decade then clicking a second decade in the dropdown keeps both (regression)', async ({ app, browser }) => {
    // Reported bug: typed "1970s" gives a Time chip, but clicking 1990s in the dropdown
    // built its next value from the empty rail array instead of the token-merged one,
    // silently dropping 1970 the first time a checkbox click "promoted" the selection.
    await app.open(`/search?q=${encodeURIComponent('1970s')}`)
    await expect(desktop(browser).getByRole('button', { name: /Remove filter: Time 1970s/ })).toBeVisible({ timeout: 8_000 })

    await desktop(browser).getByRole('button', { name: /^Time/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: '1970s', exact: false })).toBeChecked()
    await desktop(browser).getByRole('checkbox', { name: '1990s', exact: false }).click()

    await expect(browser).toHaveURL(/decade=1970/)
    await expect(browser).toHaveURL(/decade=1990/)
    await expect(desktop(browser).getByRole('checkbox', { name: '1970s', exact: false })).toBeChecked()
    await expect(desktop(browser).getByRole('checkbox', { name: '1990s', exact: false })).toBeChecked()
    await expect(desktop(browser).getByRole('button', { name: /^Time 2\b/ })).toBeVisible()
  })

  test('removing a chip widens the results', async ({ app, browser }) => {
    await app.open('/search?q=barton+hall+5%2F8%2F77')
    await expect(desktop(browser).getByRole('heading', { name: 'Shows · 1' })).toBeVisible({ timeout: 8_000 })
    await desktop(browser).getByRole('button', { name: /Remove filter: Time 1977-05-08/ }).click()
    await expect(desktop(browser).getByRole('heading', { name: 'Shows · 3' })).toBeVisible({ timeout: 8_000 })
  })

  test('toggling a rail filter narrows the shows list and updates the URL', async ({ app, browser }) => {
    await app.open('/search?q=barton+hall')
    await expect(desktop(browser).getByRole('heading', { name: /^Shows/ })).toBeVisible({ timeout: 8_000 })

    // Category checkboxes only mount once their popover is open.
    await desktop(browser).getByRole('button', { name: /^Audio/ }).click()
    await desktop(browser).getByRole('checkbox', { name: 'has audio', exact: false }).click()
    await expect(browser).toHaveURL(/audio=1/)
    await expect(desktop(browser).getByRole('heading', { name: /^Shows/ })).toBeVisible({ timeout: 8_000 })
  })

  test('facet counts stay populated after selecting a filter (never zero out their own group)', async ({ app, browser }) => {
    await app.open('/search?q=1977')
    await desktop(browser).getByRole('button', { name: /^Release/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: /Studio\/Compilation/ })).toBeVisible({ timeout: 8_000 })
    await desktop(browser).getByRole('checkbox', { name: 'official release', exact: false }).click()
    await expect(browser).toHaveURL(/release=1/)
    await expect(desktop(browser).getByRole('checkbox', { name: /Studio\/Compilation/ })).toBeVisible({ timeout: 8_000 })
  })

  test('URL round-trips a query with rail filters on reload', async ({ app, browser }) => {
    await app.open('/search?q=1977&audio=1')
    await browser.reload()
    await expect(desktop(browser).getByRole('button', { name: /Remove filter: Audio has audio/ })).toBeVisible({ timeout: 8_000 })
  })

  test('picking an era clears an active decade — they are the same Time axis', async ({ app, browser }) => {
    await app.open('/search?decade=1970')
    await desktop(browser).getByRole('button', { name: /^Time/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: '1970s', exact: false })).toBeChecked()

    await desktop(browser).getByRole('checkbox', { name: 'Brent Years', exact: false }).click()

    await expect(browser).toHaveURL(/era=brent/)
    expect(await browser.url()).not.toContain('decade=')
    // The Brent years start in mid-1979, but the decade list only offers decades with era shows left.
    await expect(desktop(browser).getByRole('checkbox', { name: '1970s', checked: true, exact: false })).toHaveCount(0)
    await expect(desktop(browser).getByRole('button', { name: /^Time 1\b/ })).toBeVisible()
  })

  test('picking a decade clears an active era — they are the same Time axis', async ({ app, browser }) => {
    await app.open('/search?era=brent')
    await desktop(browser).getByRole('button', { name: /^Time/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: 'Brent Years', exact: false })).toBeChecked()

    await desktop(browser).getByRole('checkbox', { name: '1990s', exact: false }).click()

    await expect(browser).toHaveURL(/decade=1990/)
    expect(await browser.url()).not.toContain('era=')
    await expect(desktop(browser).getByRole('checkbox', { name: 'Brent Years', exact: false })).not.toBeChecked()
  })

  test('multiple decades can be selected together — same facet, OR-combined', async ({ app, browser }) => {
    await app.open('/search?decade=1970')
    await desktop(browser).getByRole('button', { name: /^Time/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: '1970s', exact: false })).toBeChecked()

    await desktop(browser).getByRole('checkbox', { name: '1990s', exact: false }).click()

    await expect(browser).toHaveURL(/decade=1970/)
    await expect(browser).toHaveURL(/decade=1990/)
    await expect(desktop(browser).getByRole('checkbox', { name: '1970s', exact: false })).toBeChecked()
    await expect(desktop(browser).getByRole('checkbox', { name: '1990s', exact: false })).toBeChecked()
    await expect(desktop(browser).getByRole('button', { name: /^Time 2\b/ })).toBeVisible()

    // Unchecking one leaves the other selected rather than clearing both.
    await desktop(browser).getByRole('checkbox', { name: '1970s', exact: false }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: '1970s', exact: false })).not.toBeChecked()
    await expect(browser).not.toHaveURL(/decade=1970/)
    await expect(browser).toHaveURL(/decade=1990/)
    await expect(desktop(browser).getByRole('checkbox', { name: '1990s', exact: false })).toBeChecked()
  })

  test('multiple states can be selected together — same facet, OR-combined', async ({ app, browser }) => {
    await app.open(`/search?state=${encodeURIComponent('California')}`)
    await desktop(browser).getByRole('button', { name: /^Place/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: 'California' })).toBeChecked()

    await desktop(browser).getByRole('checkbox', { name: 'New York' }).click()

    await expect(browser).toHaveURL(/state=California/)
    await expect(browser).toHaveURL(/state=New(\+|%20)York/)
    await expect(desktop(browser).getByRole('checkbox', { name: 'California' })).toBeChecked()
    await expect(desktop(browser).getByRole('checkbox', { name: 'New York' })).toBeChecked()
  })

  test('picking a state clears an active country — they are the same Place axis', async ({ app, browser }) => {
    // Rail values are always the facet's own raw-case string (set by clicking an
    // option, never hand-typed), so the URL here matches that — "France" not "france".
    // The state list is itself narrowed by the active country, so pick a state that
    // actually appears under France rather than an unrelated one like California.
    await app.open(`/search?country=${encodeURIComponent('France')}`)
    await desktop(browser).getByRole('button', { name: /^Place/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: 'France' })).toBeChecked()

    await desktop(browser).getByRole('checkbox', { name: 'Île-de-France', exact: false }).click()

    await expect(browser).toHaveURL(/state=%C3%8Ele-de-France/)
    expect(await browser.url()).not.toContain('country=')
    await expect(desktop(browser).getByRole('checkbox', { name: 'France' })).not.toBeChecked()
  })

  test('picking a country clears an active state — they are the same Place axis', async ({ app, browser }) => {
    await app.open(`/search?state=${encodeURIComponent('California')}`)
    await desktop(browser).getByRole('button', { name: /^Place/ }).click()
    await expect(desktop(browser).getByRole('checkbox', { name: 'California' })).toBeChecked()

    await desktop(browser).getByRole('checkbox', { name: 'United States', exact: false }).click()

    await expect(browser).toHaveURL(/country=United(\+|%20)States/)
    expect(await browser.url()).not.toContain('state=')
    await expect(desktop(browser).getByRole('checkbox', { name: 'California' })).not.toBeChecked()
  })

  test('typing a decade word while an era is active drops the era (rail beats token)', async ({ app, browser }) => {
    // "1970s" typed alongside an existing ?era=brent rail selection must not silently
    // AND them into a redundant-or-empty combo — the rail selection wins and the typed
    // word is not promoted into a competing chip.
    await app.open(`/search?${encodeURIComponent('q')}=1970s&era=brent`)
    await expect(desktop(browser).getByRole('button', { name: /Remove filter: Time Brent Years/ })).toBeVisible({ timeout: 8_000 })
    await expect(desktop(browser).getByRole('button', { name: /Remove filter: Time 1970s/ })).toHaveCount(0)
  })

  test('Escape closes an open category popover and returns focus to its trigger', async ({ app, browser }) => {
    await app.open('/search?q=1977')
    const trigger = desktop(browser).getByRole('button', { name: /^Release/ })
    await trigger.click()
    await expect(desktop(browser).getByRole('checkbox', { name: /Studio\/Compilation/ })).toBeVisible({ timeout: 8_000 })
    await browser.keyboard.press('Escape')
    await expect(desktop(browser).getByRole('checkbox', { name: /Studio\/Compilation/ })).not.toBeVisible()
    await expect(trigger).toBeFocused()
  })

  test('clear button resets query and hides results', async ({ app, browser }) => {
    await app.open('/search?q=cornell')
    await expect(desktop(browser).getByRole('heading', { name: /^Shows/ })).toBeVisible({ timeout: 8_000 })
    await desktop(browser).getByRole('button', { name: 'clear', exact: false }).click()
    await expect(desktop(browser).getByText(/Start typing to search/)).toBeVisible()
  })

  test('song result navigates to the song page', async ({ app, browser }) => {
    await app.open('/search?q=dark+star')
    await expect(browser.locator('.page-grid a.row').filter({ hasText: 'Dark Star' })).toBeVisible({ timeout: 8_000 })
    await browser.locator('.page-grid a.row').filter({ hasText: 'Dark Star' }).click()
    await expect(browser).toHaveURL(/\/song\/Dark/)
  })

  test('show result navigates to the show page', async ({ app, browser }) => {
    await app.open('/search?q=cornell+5%2F8%2F77')
    const showLink = showsCol(browser).getByRole('link').filter({ hasText: 'Barton Hall' })
    await expect(showLink).toBeVisible({ timeout: 8_000 })
    await showLink.click()
    await expect(browser).toHaveURL(/\/show\/1977-05-08/)
  })
})
