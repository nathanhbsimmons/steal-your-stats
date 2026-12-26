import { createRequire } from 'node:module'
import type { Browser, BrowserContextOptions, BrowserType, LaunchOptions } from '@playwright/test'

const NAMES = ['chromium', 'firefox', 'webkit'] as const

/**
 * The browser a run uses, from E2E_BROWSER. `chromium` (the default) is the engine of Chrome,
 * Edge, Brave and Samsung Internet; `webkit` is the engine of Safari and of the browsers on
 * an iPhone or iPad.
 */
export const browserName = (() => {
  const name = process.env.E2E_BROWSER || 'chromium'
  const known = NAMES.find(n => n === name)
  if (!known) throw new Error(`E2E_BROWSER is "${name}"; use one of ${NAMES.join(', ')}`)
  return known
})()

/**
 * Makes every page of this run a touch screen: `(pointer: coarse)`, `(hover: none)` and touch
 * events. e2e has no `hasTouch` option, and without this a "tablet" would be a small desktop
 * window and get the desktop layout. So this adds the option where e2e's own Playwright opens
 * a browser context.
 */
export function useTouchScreen() {
  const fromEngine = createRequire(import.meta.resolve('@e2e-dev/web'))
  const type = (fromEngine('playwright-core') as Record<typeof browserName, BrowserType>)[browserName]
  const launch = type.launch.bind(type)
  type.launch = async (options?: LaunchOptions): Promise<Browser> => {
    const browser = await launch(browserName === 'firefox' ? { ...options, firefoxUserPrefs: FINGER } : options)
    const newContext = browser.newContext.bind(browser)
    browser.newContext = (context?: BrowserContextOptions) => newContext({ ...context, hasTouch: true })
    return browser
  }
}

/** Firefox reports the machine's own pointer whatever `hasTouch` says. 1 is a coarse pointer without hover. */
const FINGER = { 'ui.primaryPointerCapabilities': 1, 'ui.allPointerCapabilities': 1 }
