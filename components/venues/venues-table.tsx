'use client'

import React, { useEffect, useState, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { slugifyVenue } from '@/lib/utils'
import { SearchIcon } from '@/components/ui/media-icons'

export interface VenueStat {
  name: string
  city: string
  state?: string
  country: string
  showCount: number
  firstYear: number
  lastYear: number
}

function useDebounce<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function VenuesTable({ initialVenues, initialTotal }: { initialVenues: VenueStat[]; initialTotal: number }) {
  const [venues] = useState<VenueStat[]>(initialVenues)
  const [total] = useState(initialTotal)
  const [query, setQuery] = useState('')
  const dq = useDebounce(query, 200)
  const router = useRouter()

  const filtered = useMemo(() => {
    if (!dq) return venues
    const q = dq.toLowerCase()
    return venues.filter(v =>
      v.name.toLowerCase().includes(q) ||
      v.city.toLowerCase().includes(q) ||
      (v.state ?? '').toLowerCase().includes(q)
    )
  }, [venues, dq])

  const topVenue = venues.sort((a, b) => b.showCount - a.showCount)[0]

  return (
    <>
      <div className="page-head">
        <div>
          <div className="kicker">Venues · VI</div>
          <h2><span className="italic">Halls</span> and fields.</h2>
          <div className="lede">
            {total > 0
              ? `${total} unique venue${total !== 1 ? 's' : ''} in the archive.`
              : '25 unique venues to truck through.'
            }
          </div>
        </div>
        <div className="toolbar">
          <div className="filter-input" style={{ maxWidth: 280 }}>
            <span style={{ color: 'var(--ink-3)' }}><SearchIcon /></span>
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="filter venues…"
              aria-label="Filter venues"
            />
            {query && <button type="button" className="clear" aria-label="Clear filter" onClick={() => setQuery('')}>×</button>}
          </div>
        </div>
      </div>

      <div className="kpi-row">
        <div className="kpi">
          <div className="label">Unique Venues</div>
          <div className="val">{total > 0 ? total.toLocaleString() : '—'}</div>
        </div>
        <div className="kpi">
          <div className="label">Most-played Venue</div>
          <div className="val" style={{ fontSize: 24, marginTop: 8 }}>{topVenue?.name ?? '—'}</div>
          <div className="annot">{topVenue ? `${topVenue.showCount} shows` : ''}</div>
        </div>
        <div className="kpi">
          <div className="label">Showing</div>
          <div className="val">{filtered.length}</div>
          <div className="annot">{query ? 'filtered' : 'all venues'}</div>
        </div>
      </div>

      <table className="tbl venues-tbl">
        <thead>
          <tr>
            <th>#</th>
            <th>Venue</th>
            <th>City</th>
            <th className="r">Shows</th>
            <th className="r">Years Active</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((v, i) => (
            <tr
              key={v.name + v.city}
              className={i === 0 && !query ? 'hi' : ''}
              style={{ cursor: 'pointer' }}
              onClick={() => router.push(`/venues/${slugifyVenue(v.name, v.city)}`)}
            >
              <td className="num">{String(i + 1).padStart(2, '0')}</td>
              <td>
                <Link href={`/venues/${slugifyVenue(v.name, v.city)}`} className="tbl-title" onClick={e => e.stopPropagation()}>
                  {v.name}
                </Link>
                {i === 0 && !query && <span className="tbl-sub">★ most played</span>}
                <span className="tbl-sub phone-only">
                  {v.city}{v.state ? `, ${v.state}` : ''}, {v.country} · {v.firstYear === v.lastYear ? v.firstYear : `${v.firstYear}–${v.lastYear}`}
                </span>
              </td>
              <td>
                {v.city}{v.state ? `, ${v.state}` : ''}, {v.country}
              </td>
              <td className="r">{v.showCount.toLocaleString()}</td>
              <td className="r">{v.firstYear} – {v.lastYear}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
