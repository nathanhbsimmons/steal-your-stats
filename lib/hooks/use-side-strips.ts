'use client'

import { useEffect } from 'react'

// More than any rounding or scrollbar; the strips are as wide as the notch, about 60px.
const MIN_STRIPS = 40

/* Brave and some other iPhone browsers keep a sideways page out of the area beside the
   notch, even with viewport-fit=cover, and fill the strip at each side with the page's
   background color. Sets data-side-strips on <html> there, so CSS can fade the page into
   them. Chrome paints its own dark strips, which a fade to cream would only make worse. */
export function useSideStrips() {
  useEffect(() => {
    const ua = navigator.userAgent
    if (!/iPhone/.test(ua) || /CriOS/.test(ua)) return
    const root = document.documentElement
    const update = () => {
      // iOS reports the upright size whichever way the phone is held.
      const long = Math.max(screen.width, screen.height)
      const sideways = window.innerWidth > window.innerHeight
      root.toggleAttribute('data-side-strips', sideways && long - root.clientWidth > MIN_STRIPS)
    }
    update()
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('resize', update)
      root.removeAttribute('data-side-strips')
    }
  }, [])
}
