'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { CANONICAL_SONG_COUNT } from '@/lib/ids'
import { MailIcon, SearchIcon } from '@/components/ui/media-icons'

// Replaces components/vault/chapters.tsx + the search box in masthead.tsx.
export const CHAPTERS = [
  { id: 'home',    num: 'I',    label: 'Home',         href: '/',        badge: null },
  { id: 'search',  num: 'II',   label: 'Search',       href: '/search',  badge: null },
  { id: 'songs',   num: 'III',  label: 'Songs',        href: '/songs',   badge: String(CANONICAL_SONG_COUNT) },
  { id: 'recent',  num: 'IV',   label: 'Recent',       href: '/recent',  badge: null },
  { id: 'members', num: 'V',    label: 'Band Members', href: '/artists', badge: null },
  { id: 'venues',  num: 'VI',   label: 'Venues',       href: '/venues',  badge: null },
  { id: 'shows',   num: 'VII',  label: 'Shows',        href: '/shows',   badge: null },
  { id: 'tour-map', num: 'VIII', label: 'Tour Map',    href: '/tour-map', badge: null },
  { id: 'eras',    num: 'IX',   label: 'Eras',         href: '/eras',    badge: null },
  { id: 'stats',   num: 'X',    label: 'Stats',        href: '/stats',   badge: null },
  { id: 'export',  num: 'XI',   label: 'Export',       href: '/export',  badge: null },
]

export function getActiveId(pathname: string): string {
  if (pathname === '/') return 'home'
  if (pathname.startsWith('/search')) return 'search'
  if (pathname.startsWith('/songs') || pathname.startsWith('/song')) return 'songs'
  if (pathname.startsWith('/recent')) return 'recent'
  if (pathname.startsWith('/artists')) return 'members'
  if (pathname.startsWith('/venues')) return 'venues'
  if (pathname.startsWith('/shows')) return 'shows'
  if (pathname.startsWith('/tour-map')) return 'tour-map'
  if (pathname.startsWith('/eras')) return 'eras'
  if (pathname.startsWith('/stats')) return 'stats'
  if (pathname.startsWith('/export')) return 'export'
  if (pathname.startsWith('/support')) return 'support'
  return 'home'
}

interface SpineProps {
  search: string
  setSearch: (v: string) => void
  folded: boolean
  setFolded: (v: boolean) => void
}

export function Spine({ search, setSearch, folded, setFolded }: SpineProps) {
  const pathname = usePathname()
  const router = useRouter()
  const activeId = getActiveId(pathname)
  const inputRef = useRef<HTMLInputElement>(null)

  // ⌘K focuses search (expands the spine first if folded); ⌘B toggles fold.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      const k = e.key.toLowerCase()
      if (k === 'k') {
        e.preventDefault()
        if (folded) { setFolded(false); requestAnimationFrame(() => inputRef.current?.focus()) }
        else inputRef.current?.focus()
      } else if (k === 'b') {
        e.preventDefault()
        setFolded(!folded)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [folded, setFolded])

  const [tip, setTip] = useState<{ text: string; top: number } | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const showTip = (text: string) => (e: React.SyntheticEvent<HTMLElement>) => {
    if (!folded || !wrapRef.current) return
    const r = e.currentTarget.getBoundingClientRect()
    setTip({ text, top: r.top + r.height / 2 - wrapRef.current.getBoundingClientRect().top })
  }
  const hideTip = () => setTip(null)

  const onSearch = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) router.push(`/search?q=${encodeURIComponent(search.trim())}`)
  }

  const supportHref = `/support?from=${encodeURIComponent(pathname)}`

  return (
    <div className="spine-wrap" ref={wrapRef}>
      <aside className="spine" aria-label="Chapter navigation">
        <Link href="/" className="spine-wm" aria-label="Steal Your Stats — home">
          {folded ? <>S<span className="your">y</span>S</> : <>Steal<span className="your">your</span>Stats</>}
        </Link>

        {folded ? (
          <button type="button" className="spine-search-icon" aria-label="Search" onMouseEnter={showTip('Search ⌘K')} onMouseLeave={hideTip} onFocus={showTip('Search ⌘K')} onBlur={hideTip} onClick={() => router.push('/search')}><SearchIcon /></button>
        ) : (
          <label className="spine-search">
            <span className="g" aria-hidden="true"><SearchIcon /></span>
            <input
              ref={inputRef}
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={onSearch}
              placeholder="search…"
              aria-label="Search songs, shows, venues"
            />
            <span className="kbd" aria-hidden="true">⌘K</span>
          </label>
        )}

        <nav className="spine-list">
          {CHAPTERS.map(c => (
            <Link
              key={c.id}
              href={c.href}
              className={activeId === c.id ? 'active' : ''}
              aria-current={activeId === c.id ? 'page' : undefined}
              aria-label={folded ? c.label : undefined}
              onMouseEnter={showTip(c.label)}
              onMouseLeave={hideTip}
              onFocus={showTip(c.label)}
              onBlur={hideTip}
            >
              <span className="num">{c.num}</span>
              {!folded && <span className="label">{c.label}</span>}
              {!folded && c.badge && <span className="badge">{c.badge}</span>}
            </Link>
          ))}
        </nav>

        <div className="spine-foot">
          <Link
            href={supportHref}
            className={activeId === 'support' ? 'active' : ''}
            aria-current={activeId === 'support' ? 'page' : undefined}
            aria-label={folded ? 'Support & feedback' : undefined}
            onMouseEnter={showTip('Support & feedback')}
            onMouseLeave={hideTip}
            onFocus={showTip('Support & feedback')}
            onBlur={hideTip}
          >
            {folded ? <MailIcon /> : 'Support & feedback'}
          </Link>
        </div>
      </aside>

      {folded && tip && <span className="spine-tip" role="tooltip" style={{ top: tip.top }}>{tip.text}</span>}

      <button
        type="button"
        className="spine-notch"
        onClick={() => setFolded(!folded)}
        aria-label={folded ? 'Expand sidebar' : 'Fold sidebar'}
        aria-expanded={!folded}
        aria-keyshortcuts="Meta+B Control+B"
      >
        <span aria-hidden="true">{folded ? '›' : '‹'}</span>
        <span className="tip" role="tooltip">{folded ? 'Expand' : 'Fold'} <kbd>⌘B</kbd></span>
      </button>
    </div>
  )
}
