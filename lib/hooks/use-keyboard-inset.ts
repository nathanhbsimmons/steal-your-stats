'use client'

import { useEffect } from 'react'

// Browser toolbars sliding in and out change the height by less than this;
// on-screen keyboards change it by more.
const MIN_KEYBOARD_HEIGHT = 120

const NON_TEXT_INPUTS = new Set(['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color'])

function isTextField(el: Element | null): boolean {
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(el.type)
  return el instanceof HTMLTextAreaElement
}

/* While a touch device's on-screen keyboard is open, sets data-keyboard="open"
   on <html> so CSS can put away the bars pinned to the bottom, and --kb-inset to
   the part of the page the keyboard covers. That part is 0 where the browser
   resizes the page for the keyboard (Chrome and Brave on Android, through
   interactive-widget) and the keyboard's height where it doesn't (iOS). */
export function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv || typeof window.matchMedia !== 'function') return
    const coarse = window.matchMedia('(pointer: coarse)')
    const root = document.documentElement
    let width = window.innerWidth
    let fullHeight = window.innerHeight

    const clear = () => {
      delete root.dataset.keyboard
      root.style.removeProperty('--kb-inset')
    }
    const update = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth
        fullHeight = 0
      }
      fullHeight = Math.max(fullHeight, window.innerHeight)
      const visible = vv.height * vv.scale // undo pinch zoom
      const open = coarse.matches
        && isTextField(document.activeElement)
        && fullHeight - visible > MIN_KEYBOARD_HEIGHT
      if (!open) { clear(); return }
      const justOpened = root.dataset.keyboard !== 'open'
      root.dataset.keyboard = 'open'
      root.style.setProperty('--kb-inset', `${Math.max(0, Math.round(window.innerHeight - visible))}px`)
      // Putting the bars away changes the layout, so check the field is still on screen.
      if (justOpened) document.activeElement?.scrollIntoView({ block: 'nearest' })
    }

    vv.addEventListener('resize', update)
    window.addEventListener('resize', update)
    document.addEventListener('focusin', update)
    return () => {
      vv.removeEventListener('resize', update)
      window.removeEventListener('resize', update)
      document.removeEventListener('focusin', update)
      clear()
    }
  }, [])
}
