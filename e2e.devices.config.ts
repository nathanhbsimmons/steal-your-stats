import type { E2EConfig } from 'e2e'
import { web } from '@e2e-dev/web'
import { app } from './tests/e2e/app-server'
import { touchChromium } from './tests/e2e/touch-browser'

const device = (name: string, width: number, height: number, deviceScaleFactor: number) => ({
  name,
  engine: web({ browser: touchChromium(), viewport: { width, height }, deviceScaleFactor }),
  app,
})

/** The layout and the player on phone, Surface Duo and iPad Mini screens, with touch input. */
export default {
  tests: 'tests/e2e/devices/*.e2e.ts',
  targets: [
    device('phone', 390, 844, 3),
    device('phone-landscape', 844, 390, 3),
    device('duo', 540, 720, 2.5),
    device('duo-spanned', 1114, 720, 2.5),
    device('ipad-mini', 768, 1024, 2),
    device('ipad-mini-landscape', 1024, 768, 2),
  ],
  actionTimeout: 10_000,
  timeout: 60_000,
  output: '.e2e/devices',
} satisfies E2EConfig
