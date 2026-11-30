'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { FIRST_YEAR, LAST_YEAR } from '@/lib/tour-map/build-data'
import { computeYearStats, showsForYear } from '@/lib/tour-map/year-stats'
import { shortDate } from '@/lib/utils'
import { groupRuns } from '@/lib/tour-map/group-runs'
import { buildTimeline, locate } from '@/lib/tour-map/playback'
import { buildLegs } from '@/lib/tour-map/legs'
import type { TourMapData } from '@/lib/tour-map/types'
import { TourTable } from './tour-table'
import { usePrefersReducedMotion } from './use-reduced-motion'

const TourMap3D = dynamic(() => import('./tour-map-3d'), {
  ssr: false,
  loading: () => <p className="tour-map-note">Loading map…</p>,
})

const SPEEDS = [1, 2, 4] as const

export function TourMapClient({ data }: { data: TourMapData }) {
  const [year, setYear] = useState(1972)
  const venuesById = useMemo(() => new Map(data.venues.map(v => [v.id, v])), [data.venues])
  const yearShows = useMemo(() => showsForYear(data.shows, year), [data.shows, year])
  const stats = useMemo(() => computeYearStats(year, yearShows, venuesById), [year, yearShows, venuesById])
  const reducedMotion = usePrefersReducedMotion()

  const stops = useMemo(() => groupRuns(yearShows), [yearShows])
  const timeline = useMemo(() => buildTimeline(stops, venuesById, reducedMotion), [stops, venuesById, reducedMotion])
  const playhead = useRef<number | null>(null)
  const hold = useRef(0)
  const [stop, setStop] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1)
  const mapBox = useRef<HTMLDivElement>(null)

  const seek = useCallback((t: number | null) => {
    playhead.current = t
    setStop(t === null ? null : (locate(timeline, t)?.index ?? null))
  }, [timeline])

  // Clock: advances the playhead each animation frame; at the end of a year it rolls into the next.
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const elapsed = now - last
      last = now
      // A camera flight is under way: keep the playhead still until it lands.
      if (hold.current > 0) {
        raf = requestAnimationFrame(tick)
        return
      }
      const t = (playhead.current ?? 0) + elapsed * speed
      if (t >= timeline.total) {
        // Reduced motion: never carry on into another year without being asked.
        if (year < LAST_YEAR && !reducedMotion) {
          playhead.current = 0
          setStop(0)
          setYear(year + 1)
        } else {
          seek(timeline.total)
          setPlaying(false)
        }
        return
      }
      playhead.current = t
      const i = locate(timeline, t)?.index ?? null
      setStop(prev => (prev === i ? prev : i))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, timeline, speed, year, seek, reducedMotion])

  const togglePlay = useCallback(() => {
    if (!stops.length) return
    if (playing) {
      setPlaying(false)
      return
    }
    if (playhead.current === null || playhead.current >= timeline.total) seek(0)
    setPlaying(true)
    // Bring the whole map into view; scroll-margin on the box keeps it clear of the player bar.
    mapBox.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' })
  }, [stops.length, playing, timeline.total, seek, reducedMotion])

  // Space plays and pauses, unless the keypress belongs to something else: typing, or a focused
  // button or link (Space activates those). The year slider ignores Space, so it is allowed through.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t?.closest('button, a, select, textarea, [contenteditable="true"], [role="dialog"]')) return
      if (t instanceof HTMLInputElement && t.type !== 'range') return
      e.preventDefault()
      togglePlay()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [togglePlay])

  const step = (dir: 1 | -1) => {
    setPlaying(false)
    const from = stop ?? (dir === 1 ? -1 : stops.length)
    const next = Math.min(stops.length - 1, Math.max(0, from + dir))
    const entry = timeline.entries[next]
    if (entry) seek(entry.arrive)
  }

  const showWholeYear = () => {
    setPlaying(false)
    seek(null)
  }

  const onYearInput = (value: number) => {
    setPlaying(false)
    playhead.current = null
    setStop(null)
    setYear(value)
  }

  const legs = useMemo(() => buildLegs(stops, venuesById), [stops, venuesById])
  const current = stop !== null ? stops[stop] : undefined
  const currentVenue = current ? venuesById.get(current.venueId) : undefined
  const showsSoFar = stop !== null ? stops.slice(0, stop + 1).reduce((n, s) => n + s.dates.length, 0) : 0
  const caption = current && currentVenue ? (
    <>
      <span className="when">
        {shortDate(current.dates[0])}
        {current.dates.length > 1 ? ` – ${shortDate(current.dates[current.dates.length - 1])}` : ''}
      </span>
      <span className="where">{currentVenue.name}, {currentVenue.city}</span>
      <span className="meta">
        {current.dates.length > 1 ? `${current.dates.length} nights · ` : ''}show {showsSoFar} of {stats.shows}
      </span>
    </>
  ) : null

  const yearControl = (
    <div className="tour-year" title="Drag, or use ← and → once focused, to change the year">
      <label htmlFor="tour-year">Year</label>
      <input
        id="tour-year"
        type="range"
        min={FIRST_YEAR}
        max={LAST_YEAR}
        step={1}
        value={year}
        onChange={e => onYearInput(Number(e.target.value))}
        aria-valuetext={`${year}, ${stats.shows} shows`}
      />
      <span className="tour-year-val" aria-hidden="true">{year}</span>
    </div>
  )

  const playControls = (
    <div className="tour-play" role="group" aria-label="Playback">
      <button type="button" className="tour-btn" onClick={() => step(-1)} aria-label="Previous stop" title="Previous stop" disabled={!stops.length}>‹</button>
      <button
        type="button"
        className="tour-btn main"
        onClick={togglePlay}
        aria-label={playing ? 'Pause tour' : `${stop === null ? 'Play' : 'Resume'} ${year} tour`}
        aria-keyshortcuts="Space"
        title={playing ? 'Pause (Space)' : `Play the ${year} tour show by show (Space)`}
        disabled={!stops.length}
      >
        {playing ? 'Pause' : stop === null ? 'Play' : 'Resume'}
      </button>
      <button type="button" className="tour-btn" onClick={() => step(1)} aria-label="Next stop" title="Next stop" disabled={!stops.length}>›</button>
      <button
        type="button"
        className="tour-btn"
        onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
        aria-label={`Playback speed ${speed} times`}
        title="Playback speed: click to switch between 1×, 2× and 4×"
      >
        {speed}×
      </button>
    </div>
  )

  return (
    <>
      <div className="tour-head">
        <h2>On the road, <span className="italic">{year}.</span></h2>
        <p className="tour-about">
          <span>The Grateful Dead’s complete touring route, one year at a time.</span>
          <span>
            Press <strong>Play</strong> to watch it unfold or click a pin for its shows; drag to move, scroll or pinch
            to zoom, right-drag to tilt.
          </span>
        </p>
        <dl className="tour-stats" aria-live="polite">
          <div><dt>Shows</dt><dd>{stats.shows}</dd></div>
          <div><dt>Miles (approx.)</dt><dd>{stats.miles.toLocaleString()}</dd></div>
        </dl>
      </div>

      {/* While playing, announce each leg as it begins rather than every stop; when paused or stepping, the stop. */}
      <p className="sr-only" aria-live="polite">
        {stop === null || !currentVenue
          ? ''
          : playing
            ? `${year}: ${legs.find(l => stop >= l.from && stop <= l.to)?.label ?? ''}`
            : `Stop ${stop + 1} of ${stops.length}: ${currentVenue.name}, ${currentVenue.city}, ${shortDate(current!.dates[0])}`}
      </p>

      <a className="tour-skip" href="#tour-shows">Skip the map to the list of {year} shows</a>

      <div ref={mapBox} className="tour-map-box">
        <TourMap3D
          venues={data.venues}
          yearShows={yearShows}
          playback={{ timeline, playhead, playing, stop, caption, onWholeYear: showWholeYear, hold }}
          controls={{ left: yearControl, right: playControls }}
        />
      </div>

      <div id="tour-shows" tabIndex={-1}>
        <TourTable shows={yearShows} venuesById={venuesById} />
      </div>
    </>
  )
}
