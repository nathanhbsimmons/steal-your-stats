import type { TourShow, TourStop } from './types'

// A run can skip a night or two (Fri, Sat, Mon) and still be one stand; a later return is a new stop.
const MAX_RUN_GAP_DAYS = 3
const DAY_MS = 86_400_000

const dayNumber = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DAY_MS

export function groupRuns(shows: TourShow[]): TourStop[] {
  const stops: TourStop[] = []
  for (const show of shows) {
    const prev = stops[stops.length - 1]
    const gap = prev ? dayNumber(show.date) - dayNumber(prev.dates[prev.dates.length - 1]) : Infinity
    if (prev && prev.venueId === show.venueId && gap <= MAX_RUN_GAP_DAYS) prev.dates.push(show.date)
    else stops.push({ venueId: show.venueId, dates: [show.date] })
  }
  return stops
}
