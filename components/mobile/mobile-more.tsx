'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CHAPTERS } from '@/components/vault/spine'

const MORE_IDS = ['recent', 'members', 'venues', 'tour-map', 'eras', 'export']
const MORE = CHAPTERS.filter(c => MORE_IDS.includes(c.id))

/* Last tab in the dock: opens a list of the pages that have no tab of their own. */
export function MobileMore({ active }: { active: boolean }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => { setOpen(false) }, [pathname])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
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

  const isCurrent = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`) || (href === '/artists' && pathname.startsWith('/member/'))

  return (
    <div className="mv-more" ref={rootRef}>
      {open && (
        <div className="mv-more-list" id="mv-more-list">
          {MORE.map(c => (
            <Link
              key={c.id}
              href={c.href}
              className={isCurrent(c.href) ? 'active' : undefined}
              aria-current={isCurrent(c.href) ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              {c.label}
            </Link>
          ))}
        </div>
      )}
      <button
        ref={buttonRef}
        type="button"
        className={`mv-tab${active ? ' active' : ''}`}
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls={open ? 'mv-more-list' : undefined}
      >
        <span className="num" aria-hidden="true">···</span>
        <span className="lab">More</span>
      </button>
    </div>
  )
}
