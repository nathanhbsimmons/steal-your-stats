import type { E2EConfig } from 'e2e'
import { web } from '@e2e-dev/web'
import { app } from './tests/e2e/app-server'
import { browserName, useTouchScreen } from './tests/e2e/browsers'

useTouchScreen()

const device = (name: string, width: number, height: number, deviceScaleFactor: number) => ({
  name,
  engine: web({ browser: browserName, viewport: { width, height }, deviceScaleFactor }),
  app,
})

/**
 * The layout and the player on phone, iPhone Duo and iPad Mini screens, with touch input.
 * The iPhone Duo sizes are what Safari leaves for a page while its controls show:
 * https://webkit.org/blog/18486/webkit-features-for-safari-27-1/
 */
export default {
  tests: 'tests/e2e/devices/*.e2e.ts',
  targets: [
    device('phone', 390, 844, 3),
    device('phone-landscape', 844, 390, 3),
    device('duo-closed', 382, 580, 3),
    device('duo-closed-landscape', 594, 368, 3),
    device('duo-open', 669, 867, 3),
    device('duo-open-landscape', 951, 585, 3),
    device('ipad-mini', 768, 1024, 2),
    device('ipad-mini-landscape', 1024, 768, 2),
  ],
  actionTimeout: 10_000,
  timeout: 60_000,
  output: `.e2e/devices-${browserName}`,
} satisfies E2EConfig
