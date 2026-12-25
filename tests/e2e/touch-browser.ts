import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { BrowserProvider } from '@e2e-dev/web'

/** Blink's values for "coarse" pointers and "none" hover, i.e. a finger. */
const FINGER = 'primaryPointerType=2,availablePointerTypes=2,primaryHoverType=1,availableHoverTypes=1,maxTouchPoints=5'

/** The Chromium that `e2e-web install chromium` downloads for the engine's own Playwright. */
function chromiumPath(): string {
  const fromEngine = createRequire(import.meta.resolve('@e2e-dev/web'))
  const { chromium } = fromEngine('playwright-core') as { chromium: { executablePath(): string } }
  return chromium.executablePath()
}

async function devToolsUrl(profile: string, child: ChildProcess, signal: AbortSignal): Promise<string> {
  for (;;) {
    signal.throwIfAborted()
    if (child.exitCode !== null) throw new Error(`Chromium exited with code ${child.exitCode} before it was ready`)
    // Chromium writes the port it picked, then the browser's path, one per line.
    const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')
    if (port && path) return `ws://127.0.0.1:${port}${path}`
    await new Promise(resolve => setTimeout(resolve, 50))
  }
}

/**
 * A local Chromium that reports touch input to the page: `(pointer: coarse)`, `(hover: none)`
 * and `navigator.maxTouchPoints`. e2e has no `hasTouch` option, and without this a "tablet"
 * would be a small desktop window and get the desktop layout.
 */
export function touchChromium(): BrowserProvider {
  return {
    name: 'touch-chromium',
    async acquire({ signal }) {
      const chromium = chromiumPath()
      const profile = await mkdtemp(join(tmpdir(), 'sys-e2e-touch-'))
      const child = spawn(chromium, [
        '--headless=new',
        '--remote-debugging-port=0',
        `--user-data-dir=${profile}`,
        '--touch-events=enabled',
        `--blink-settings=${FINGER}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--mute-audio',
        '--disable-background-networking',
        '--disable-component-update',
        // Most Linux CI machines and containers don't allow Chromium's own sandbox.
        ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
        'about:blank',
      ], { stdio: 'ignore' })
      child.on('error', () => {}) // reported through exitCode or the aborted signal
      try {
        return { id: `${child.pid}`, cdpEndpoint: await devToolsUrl(profile, child, signal), profile }
      } catch (error) {
        child.kill('SIGKILL')
        await rm(profile, { recursive: true, force: true })
        throw error
      }
    },
    async release(lease) {
      const { profile } = lease as typeof lease & { profile: string }
      try {
        process.kill(Number(lease.id))
      } catch {
        // already gone
      }
      await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    },
  }
}
