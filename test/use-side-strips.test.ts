import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useSideStrips } from '@/lib/hooks/use-side-strips'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const SAFARI = `${IPHONE} Version/26.0 Mobile/15E148 Safari/604.1` // Brave sends the same
const CHROME = `${IPHONE} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`
const ANDROID = 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'

function size(width: number, height: number) {
  vi.stubGlobal('innerWidth', width)
  vi.stubGlobal('innerHeight', height)
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(width)
}
const marked = () => document.documentElement.hasAttribute('data-side-strips')

describe('useSideStrips', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  // An iPhone Pro Max; page sizes measured from screenshots.
  it.each([
    ['Brave sideways', SAFARI, 832, 351, true],
    ['Safari sideways, which goes edge to edge', SAFARI, 956, 376, false],
    ['Brave upright', SAFARI, 440, 760, false],
    ['Chrome sideways, whose strips are dark', CHROME, 832, 316, false],
    ['Android sideways', ANDROID, 832, 316, false],
  ])('%s', (_, ua, width, height, expected) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua)
    vi.stubGlobal('screen', { width: 440, height: 956 })
    size(width, height)
    const { unmount } = renderHook(() => useSideStrips())
    expect(marked()).toBe(expected)
    unmount()
    expect(marked()).toBe(false)
  })

  it('follows the phone as it turns', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(SAFARI)
    vi.stubGlobal('screen', { width: 440, height: 956 })
    size(440, 760)
    renderHook(() => useSideStrips())
    expect(marked()).toBe(false)
    size(832, 351)
    act(() => { window.dispatchEvent(new Event('resize')) })
    expect(marked()).toBe(true)
  })
})
