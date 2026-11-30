import { haversineMiles } from './distance'
import type { TourStop, TourVenue } from './types'

// Hop time grows with distance: a short Bay Area hop is ~0.3s, SF to New York ~1.1s, an ocean ~1.4s.
const HOP_BASE_MS = 250
const HOP_MS_PER_MILE = 0.35
const HOP_MAX_MS = 1400
const DWELL_MS = 260
const DWELL_PER_NIGHT_MS = 260
// Reduced motion: no drawing animation, just a steady step from stop to stop.
const STEP_MS = 900

export interface TimelineEntry {
  /** When the hop into this stop starts drawing. */
  start: number
  /** When the hop has landed and the stop's nights begin. */
  arrive: number
  end: number
}

export interface Timeline {
  entries: TimelineEntry[]
  total: number
}

export function buildTimeline(stops: TourStop[], venuesById: Map<string, TourVenue>, reducedMotion = false): Timeline {
  const entries: TimelineEntry[] = []
  let t = 0
  stops.forEach((stop, i) => {
    const a = i > 0 ? venuesById.get(stops[i - 1].venueId) : undefined
    const b = venuesById.get(stop.venueId)
    const miles = a && b ? haversineMiles(a, b) : 0
    const hop = reducedMotion || miles === 0 ? 0 : Math.min(HOP_MAX_MS, HOP_BASE_MS + miles * HOP_MS_PER_MILE)
    const dwell = reducedMotion ? STEP_MS : DWELL_MS + DWELL_PER_NIGHT_MS * (stop.dates.length - 1)
    entries.push({ start: t, arrive: t + hop, end: t + hop + dwell })
    t += hop + dwell
  })
  return { entries, total: t }
}

export interface PlayheadPosition {
  index: number
  /** 0..1 progress of the hop arriving at `index`. */
  hop: number
  /** 0..1 progress through the stop's nights. */
  dwell: number
}

export function locate(timeline: Timeline, t: number): PlayheadPosition | null {
  const { entries } = timeline
  if (!entries.length) return null
  let lo = 0
  let hi = entries.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (entries[mid].end <= t) lo = mid + 1
    else hi = mid
  }
  const e = entries[lo]
  const hopSpan = e.arrive - e.start
  const dwellSpan = e.end - e.arrive
  return {
    index: lo,
    hop: hopSpan > 0 ? Math.min(1, Math.max(0, (t - e.start) / hopSpan)) : 1,
    dwell: dwellSpan > 0 ? Math.min(1, Math.max(0, (t - e.arrive) / dwellSpan)) : 1,
  }
}

const TRAIL_FULL = 6
const TRAIL_FADE = 14
const TRAIL_MIN = 0.12

/** Strength (0..1) of a hop `age` stops behind the playhead: the last few stay bold, older ones fade to a ghost. */
export function trailStrength(age: number): number {
  if (age < TRAIL_FULL) return 1
  return Math.max(TRAIL_MIN, 1 - (age - TRAIL_FULL + 1) / TRAIL_FADE)
}
