import type { TourShow, TourStop } from './types'

export function groupRuns(shows: TourShow[]): TourStop[] {
  const stops: TourStop[] = []
  for (const show of shows) {
    const prev = stops[stops.length - 1]
    if (prev && prev.venueId === show.venueId) prev.dates.push(show.date)
    else stops.push({ venueId: show.venueId, dates: [show.date] })
  }
  return stops
}
