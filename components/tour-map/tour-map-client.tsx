'use client'

import React, { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { FIRST_YEAR, LAST_YEAR } from '@/lib/tour-map/build-data'
import { computeYearStats, showsForYear } from '@/lib/tour-map/year-stats'
import type { TourMapData } from '@/lib/tour-map/types'
import { TourTable } from './tour-table'

const TourMap3D = dynamic(() => import('./tour-map-3d'), {
  ssr: false,
  loading: () => <p className="tour-map-note">Loading map…</p>,
})

export function TourMapClient({ data }: { data: TourMapData }) {
  const [year, setYear] = useState(1972)
  const venuesById = useMemo(() => new Map(data.venues.map(v => [v.id, v])), [data.venues])
  const yearShows = useMemo(() => showsForYear(data.shows, year), [data.shows, year])
  const stats = useMemo(() => computeYearStats(year, yearShows, venuesById), [year, yearShows, venuesById])
  const topVenue = stats.mostPlayed ? venuesById.get(stats.mostPlayed.venueId) : undefined

  return (
    <>
      <div className="page-head">
        <div>
          <div className="kicker">Tour Map · {year}</div>
          <h2>On the road, <span className="italic">{year}.</span></h2>
        </div>
        <div className="toolbar">
          <label htmlFor="tour-year">Year</label>
          <input
            id="tour-year"
            type="range"
            min={FIRST_YEAR}
            max={LAST_YEAR}
            step={1}
            value={year}
            onChange={e => setYear(Number(e.target.value))}
            aria-valuetext={`${year}, ${stats.shows} shows`}
          />
        </div>
      </div>

      <div className="kpi-row" aria-live="polite">
        <div className="kpi">
          <div className="label">Shows</div>
          <div className="val">{stats.shows}</div>
        </div>
        <div className="kpi">
          <div className="label">Miles (approx.)</div>
          <div className="val">{stats.miles.toLocaleString()}</div>
        </div>
        <div className="kpi">
          <div className="label">Most-played Venue</div>
          <div className="val" style={{ fontSize: 24, marginTop: 8 }}>{topVenue?.name ?? '—'}</div>
          <div className="annot">{stats.mostPlayed ? `${stats.mostPlayed.count} shows` : ''}</div>
        </div>
      </div>

      <div style={{ height: 'clamp(340px, 62vh, 640px)', border: '1px solid var(--rule)', margin: '16px 0', touchAction: 'none' }}>
        <TourMap3D venues={data.venues} yearShows={yearShows} />
      </div>

      <TourTable shows={yearShows} venuesById={venuesById} />
    </>
  )
}
