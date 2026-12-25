import { expect } from 'e2e'
import type { Browser } from '@e2e-dev/web'
import type { JsonValue } from 'e2e'
import { test, mockAllApis, expectNoPageErrors } from './support'
import { mockStats } from './mock-data'

const mockSetlistSongs: JsonValue = {
  songs: [
    {
      title: 'dark star', displayTitle: 'Dark Star', aliases: [],
      hints: {
        positionHints: { isCommonOpener: false, isCommonCloser: false, isCommonEncore: false },
        avgDurationSec: 900,
        topPredecessors: [{ name: 'China Cat Sunflower', count: 5 }],
        topSuccessors: [{ name: 'St. Stephen', count: 4 }],
      },
    },
    {
      title: 'bertha', displayTitle: 'Bertha', aliases: [],
      hints: {
        positionHints: { isCommonOpener: true, isCommonCloser: false, isCommonEncore: false },
        avgDurationSec: 400,
      },
    },
  ],
  total: 2,
}

test.describe('Export page — layout and navigation', () => {
  test.beforeEach(async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/export')
  })

  test('renders page heading', async ({ screen }) => {
    await expect(screen.getByText(/perfect set/i)).toBeVisible({ timeout: 8_000 })
  })

  test('shows "Setlist Builder" tab button', async ({ screen }) => {
    await expect(screen.getByRole('button', { name: /Setlist Builder/ })).toBeVisible()
  })

  test('shows "Data Export" tab button', async ({ screen }) => {
    await expect(screen.getByRole('button', { name: /Data Export/ })).toBeVisible()
  })

  test('Setlist Builder tab is active by default', async ({ browser, screen }) => {
    const builderTab = screen.getByRole('button', { name: /Setlist Builder/ })
    await expect(browser).toHaveClass(builderTab, /active/)
  })

  test('clicking Data Export tab switches content', async ({ screen }) => {
    await screen.getByRole('button', { name: /Data Export/ }).click()
    await expect(screen.getByText('Song Dossier — Markdown', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('no JS errors on load', async ({ browser }) => {
    await expectNoPageErrors(browser)
  })
})

test.describe('Export page — Data Export tab', () => {
  test.beforeEach(async ({ app, browser, screen }) => {
    await mockAllApis(browser)
    await app.open('/export')
    await screen.getByRole('button', { name: /Data Export/ }).click()
    await expect(screen.getByText('Song Dossier — Markdown', { exact: false })).toBeVisible({ timeout: 8_000 })
  })

  test('song input has default value "Dark Star"', async ({ screen }) => {
    const input = screen.getByPlaceholder('Song name…')
    await expect(input).toHaveValue('Dark Star')
  })

  test('shows dossier section checkboxes', async ({ screen }) => {
    await expect(screen.getByText('Performance facts', { exact: false }).first()).toBeVisible()
    await expect(screen.getByText('Position breakdown', { exact: false }).first()).toBeVisible()
    await expect(screen.getByText('Versions table (top 25)', { exact: false }).first()).toBeVisible()
  })

  test('sections are a labeled fieldset of real, checked checkboxes', async ({ screen }) => {
    await expect(screen.getByRole('group', { name: 'Sections', exact: false })).toBeVisible()
    await expect(screen.getByRole('checkbox', { name: /Performance facts/ })).toBeChecked()
    await expect(screen.getByRole('checkbox', { name: /Aliases & attribution/ })).not.toBeChecked()
  })

  test('a section checkbox is keyboard-toggleable', async ({ browser, screen }) => {
    const checkbox = screen.getByRole('checkbox', { name: /Performance facts/ })
    await checkbox.focus()
    await browser.keyboard.press('Space')
    await expect(checkbox).not.toBeChecked()
  })

  test('live preview shows the song title', async ({ browser, screen }) => {
    await expect(screen.getByText('STEAL YOUR STATS · SONG DOSSIER', { exact: false })).toBeVisible()
    // The preview shows the song name
    await expect(browser.locator('.col').filter({ hasText: 'Dark Star' }).first()).toBeVisible({ timeout: 8_000 })
  })

  test('typing in song input updates the live preview', async ({ screen }) => {
    const input = screen.getByPlaceholder('Song name…')
    await input.clear()
    await input.fill('Casey Jones')
    // Preview updates to show new song name
    await expect(screen.getByText('Casey Jones', { exact: false }).first()).toBeVisible({ timeout: 8_000 })
  })

  test('"↓ Download CSV" button is visible', async ({ screen }) => {
    await expect(screen.getByRole('button', { name: /Download CSV/ })).toBeVisible()
  })

  test('"↓ Download .md" button is visible and enabled with default song', async ({ screen }) => {
    const dossierBtn = screen.getByRole('button', { name: /Download .md/ })
    await expect(dossierBtn).toBeVisible()
    await expect(dossierBtn).not.toBeDisabled()
  })

  test('download .md button is disabled when song input is empty', async ({ screen }) => {
    const input = screen.getByPlaceholder('Song name…')
    await input.clear()
    const dossierBtn = screen.getByRole('button', { name: /Download .md/ })
    await expect(dossierBtn).toBeDisabled()
  })

  test('CSV download button shows "Fetching…" while loading', async ({ browser, screen }) => {
    await browser.route('**/api/stats**', async route => {
      await new Promise(r => setTimeout(r, 1500))
      await route.fulfill({ json: mockStats })
    })
    await screen.getByRole('button', { name: /Download CSV/ }).click()
    await expect(screen.getByRole('button', { name: 'Fetching…', exact: false })).toBeVisible()
  })

  test('toggling a section checkbox hides it from preview', async ({ browser, screen }) => {
    // Click the visible label text — bubbles to the wrapping <label>'s checkbox
    await browser.locator('span').filter({ hasText: 'Performance facts' }).first().click()
    // Checkbox label is still visible in the left panel
    await expect(screen.getByText('Performance facts', { exact: false }).first()).toBeVisible()
    // Preview panel (right column — parent of "Live preview" label) no longer shows the bullet
    const rightColumn = browser.locator('div:has(> div:text-is("Live preview"))')
    await expect(rightColumn).not.toContainText('Performance facts')
  })

  test('"coming in the next pressing" placeholder is visible', async ({ screen }) => {
    await expect(screen.getByText(/coming in the next pressing/)).toBeVisible()
  })
})

test.describe('Export page — Setlist Builder tab', () => {
  test('Setlist Builder content renders without crash', async ({ app, browser }) => {
    await mockAllApis(browser)
    await app.open('/export')
    // Default tab is builder — just check it doesn't crash
    await expectNoPageErrors(browser)
  })
})

test.describe('Export page — Setlist Builder accessibility', () => {
  test.beforeEach(async ({ app, browser, screen }) => {
    await mockAllApis(browser)
    await browser.route('**/api/songs**', r => r.fulfill({ json: mockSetlistSongs }))
    await app.open('/export')
    await screen.getByPlaceholder('China Cat, Dark Star, Bertha…').fill('dark')
  })

  // Search results and the added setlist can both show a song's title, so
  // scope the "Add" click to the result row (title span's immediate parent).
  async function addFromResults(browser: Browser, title: string) {
    await browser.locator(`div:has(> span:text-is("${title}"))`).first().getByRole('button', { name: /^Add/ }).click()
  }

  test('the search-is-pending state is announced in a live region', async ({ browser, screen }) => {
    await browser.route('**/api/songs**', async r => {
      await new Promise(res => setTimeout(res, 800))
      await r.fulfill({ json: mockSetlistSongs })
    })
    await screen.getByPlaceholder('China Cat, Dark Star, Bertha…').fill('darkx')
    await expect(browser.locator('[aria-live="polite"]').filter({ hasText: 'Searching…' })).toBeAttached()
  })

  test('predecessor/successor chips are toggle buttons with aria-pressed', async ({ screen }) => {
    const pred = screen.getByRole('button', { name: /China Cat Sunflower/ })
    const succ = screen.getByRole('button', { name: /St\. Stephen/ })
    await expect(pred).toHaveAttribute('aria-pressed', 'false')
    await expect(succ).toHaveAttribute('aria-pressed', 'false')

    await pred.click()
    await expect(pred).toHaveAttribute('aria-pressed', 'true')
    await succ.click()
    await expect(succ).toHaveAttribute('aria-pressed', 'true')
  })

  test('added song rows have an accessible, song-specific remove and segue control', async ({ app, browser, screen }) => {
    await addFromResults(browser, 'Dark Star')

    const removeBtn = screen.getByRole('button', { name: 'Remove Dark Star', exact: false })
    await expect(removeBtn).toBeVisible()

    const segueBtn = screen.getByRole('button', { name: /segue after Dark Star/ })
    await expect(segueBtn).toHaveAttribute('aria-pressed', 'false')
    await segueBtn.click()
    await expect(segueBtn).toHaveAttribute('aria-pressed', 'true')
  })

  test('keyboard "Move down"/"Move up" reorders the setlist and announces the move', async ({ app, browser, screen }) => {
    await addFromResults(browser, 'Dark Star')
    await addFromResults(browser, 'Bertha')

    // Starting order: Dark Star, Bertha — Dark Star is first, Bertha is last.
    await expect(screen.getByRole('button', { name: 'Move Dark Star up', exact: false })).toBeDisabled()
    await expect(screen.getByRole('button', { name: 'Move Bertha down', exact: false })).toBeDisabled()

    await screen.getByRole('button', { name: 'Move Dark Star down', exact: false }).click()

    await expect(browser.locator('[aria-live="polite"]').filter({ hasText: 'Dark Star moved to position 2 of 2' })).toBeAttached()
    // Order is now flipped: Bertha first, Dark Star last.
    await expect(screen.getByRole('button', { name: 'Move Bertha up', exact: false })).toBeDisabled()
    await expect(screen.getByRole('button', { name: 'Move Dark Star down', exact: false })).toBeDisabled()
  })

  test('clear-search button is a labeled type="button" control', async ({ screen }) => {
    const clearBtn = screen.getByRole('button', { name: 'Clear search', exact: false })
    await expect(clearBtn).toBeVisible()
    await expect(clearBtn).toHaveAttribute('type', 'button')
  })
})
