'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CHAPTERS, getActiveId } from './spine'

const TAB_IDS = ['home', 'search', 'songs', 'shows', 'stats']
const TABS = CHAPTERS.filter(c => TAB_IDS.includes(c.id))
const MORE = CHAPTERS.filter(c => !TAB_IDS.includes(c.id))

/* Bottom navigation for touch screens that are too wide for MobileShell:
   tablets, a spanned Surface Duo, phones in landscape. It replaces the spine
   there. CSS alone decides which one shows (app/touch.css). */
export function TouchNav() {
  const pathname = usePathname()
  const activeId = getActiveId(pathname)
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)

  useEffect(() => { setOpen(false) }, [pathname])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      moreRef.current?.focus()
    }
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  const moreActive = !TAB_IDS.includes(activeId)

  return (
    <div className="touch-nav" ref={rootRef}>
      <nav aria-label="Main navigation">
        {open && (
          <div className="touch-more" id="touch-more">
            {MORE.map(c => (
              <Link
                key={c.id}
                href={c.href}
                className={activeId === c.id ? 'active' : ''}
                aria-current={activeId === c.id ? 'page' : undefined}
                onClick={() => setOpen(false)}
              >
                <span className="num">{c.num}</span>
                <span>{c.label}</span>
              </Link>
            ))}
            <Link
              href={`/support?from=${encodeURIComponent(pathname)}`}
              className={activeId === 'support' ? 'active' : ''}
              aria-current={activeId === 'support' ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              <span className="num">XII</span>
              <span>Support &amp; feedback</span>
            </Link>
          </div>
        )}
        <div className="touch-tabs">
          {TABS.map(c => (
            <Link
              key={c.id}
              href={c.href}
              className={`mv-tab${activeId === c.id ? ' active' : ''}`}
              aria-current={activeId === c.id ? 'page' : undefined}
            >
              <span className="num">{c.num}</span>
              <span className="lab">{c.label}</span>
            </Link>
          ))}
          <button
            ref={moreRef}
            type="button"
            className={`mv-tab${moreActive ? ' active' : ''}`}
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            aria-controls="touch-more"
          >
            <span className="num" aria-hidden="true">···</span>
            <span className="lab">More</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
