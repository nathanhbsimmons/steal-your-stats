import type { E2EConfig } from 'e2e'
import { web } from '@e2e-dev/web'
import { app } from './tests/e2e/app-server'
import { browserName, useTouchScreen } from './tests/e2e/browsers'

useTouchScreen()

const device = (name: string, width: number, height: number, deviceScaleFactor = 2) => ({
  name,
  engine: web({ browser: browserName, viewport: { width, height }, deviceScaleFactor }),
  app,
})

/**
 * Page sizes, not screen sizes: what is left once the browser's own bars are on screen.
 *
 * - iPhone Pro Max sideways: measured from screenshots. Safari takes 64px of the 440px
 *   height, Brave 89px and Chrome 124px; the last two also leave a 62px strip on each side.
 * - iPhone and Pixel in Safari and Chrome: Playwright's device list.
 * - iPhone Duo: https://webkit.org/blog/18486/webkit-features-for-safari-27-1/
 * - Tablets: estimates. The screen less 130px for the status bar, address bar and tab row
 *   on an iPad, and less 170px on Android, which also has a navigation bar.
 * - The smallest phones: an old iPhone SE upright, and a newer one sideways in Chrome.
 */
const phones = [
  device('iphone-safari', 402, 681, 3),
  device('iphone-se-safari', 375, 553),
  device('android-chrome', 412, 839, 2.625),
  device('phone-smallest', 320, 454),
  device('iphone-safari-sideways', 956, 376, 3),
  device('iphone-brave-sideways', 832, 351, 3),
  device('iphone-chrome-sideways', 832, 316, 3),
  device('android-chrome-sideways', 863, 360, 2.625),
  device('android-short-sideways', 802, 293, 2.75),
  device('android-large-sideways', 1040, 424),
  device('phone-smallest-sideways', 667, 251),
]
const tablets = [
  device('duo-closed', 382, 580, 3),
  device('duo-closed-sideways', 594, 368, 3),
  device('duo-open', 669, 867, 3),
  device('duo-open-sideways', 951, 585, 3),
  device('ipad-mini', 744, 1003),
  device('ipad-mini-sideways', 1133, 614),
  device('ipad', 768, 894),
  device('ipad-sideways', 1024, 638),
  device('ipad-pro-13', 1032, 1246),
  device('ipad-pro-13-sideways', 1376, 902),
  device('android-tablet', 800, 1110),
  device('android-tablet-sideways', 1280, 630),
  device('android-tablet-small-sideways', 960, 430),
]

/** Phones, iPhone Duo and tablets, upright and sideways, with touch input. E2E_DEVICES picks one group. */
export default {
  tests: 'tests/e2e/devices/*.e2e.ts',
  targets: { phones, tablets }[process.env.E2E_DEVICES ?? ''] ?? [...phones, ...tablets],
  actionTimeout: 10_000,
  timeout: 60_000,
  output: `.e2e/devices-${browserName}`,
} satisfies E2EConfig
