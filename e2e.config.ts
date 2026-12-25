import type { E2EConfig } from 'e2e'
import { web } from '@e2e-dev/web'
import { app } from './tests/e2e/app-server'
import { browserName } from './tests/e2e/browsers'

/** The whole site at desktop size. Phone, iPhone Duo and iPad sizes are in e2e.devices.config.ts. */
export default {
  tests: 'tests/e2e/*.e2e.ts',
  targets: [{ name: 'desktop', engine: web({ browser: browserName, viewport: { width: 1280, height: 720 } }), app }],
  actionTimeout: 10_000,
  timeout: 60_000,
  output: `.e2e/desktop-${browserName}`,
} satisfies E2EConfig
