import type { E2EConfig } from 'e2e'

// e2e reads CI the same way: unset, '', '0' and 'false' mean a local run.
const ci = !['', '0', 'false'].includes(process.env.CI?.trim().toLowerCase() ?? '')

/** `next dev` locally, reusing one that is already running; the production build in CI. */
export const app: NonNullable<E2EConfig['targets'][number]['app']> = {
  url: 'http://localhost:3000',
  command: {
    executable: 'pnpm',
    args: [ci ? 'start' : 'dev'],
    reuseExisting: true,
    startupTimeout: 120_000,
    log: '.e2e/logs/app.log',
  },
}
