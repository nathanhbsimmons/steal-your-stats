import { describe, it, expect, vi } from 'vitest'

const afterCallbacks: Array<() => unknown> = []
vi.mock('next/server', () => ({ after: (callback: () => unknown) => { afterCallbacks.push(callback) } }))

const getArtistSetlistsPage = vi.fn()
vi.mock('@/lib/clients/setlist', () => ({
  SetlistClientImpl: class { getArtistSetlistsPage = (...args: unknown[]) => getArtistSetlistsPage(...args) },
}))

vi.mock('fs', () => {
  const mocked = {
    readFileSync: () => JSON.stringify({ setlists: [], cachedAt: 0 }),
    writeFileSync: () => {},
    mkdirSync: () => {},
    existsSync: () => false,
  }
  return { default: mocked, ...mocked }
})

import { RealtimeSongFactsService } from '@/lib/services/realtime-song-facts'

describe('refresh of a stale setlist cache', () => {
  it('may finish before Next runs its after() callback', async () => {
    getArtistSetlistsPage.mockRejectedValue(new Error('setlist.fm refused'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    await new RealtimeSongFactsService().getShowsOnDate('05', '08')
    // The refresh has failed by now, which clears it from the service.
    await new Promise(resolve => setTimeout(resolve, 20))

    expect(afterCallbacks).toHaveLength(1)
    await expect((async () => afterCallbacks[0]())()).resolves.not.toThrow()
  })
})
