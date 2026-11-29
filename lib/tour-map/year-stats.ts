import { haversineMiles } from './distance'
import { groupRuns } from './group-runs'
import type { TourShow, TourVenue, YearStats } from './types'

export function showsForYear(shows: TourShow[], year: number): TourShow[] {
  const prefix = `${year}-`
  return shows.filter(s => s.date.startsWith(prefix))
}

export function computeYearStats(year: number, yearShows: TourShow[], venuesById: Map<string, TourVenue>): YearStats {
  let miles = 0
  const stops = groupRuns(yearShows)
  for (let i = 1; i < stops.length; i++) {
    const a = venuesById.get(stops[i - 1].venueId)
    const b = venuesById.get(stops[i].venueId)
    if (a && b) miles += haversineMiles(a, b)
  }

  const counts = new Map<string, number>()
  for (const s of yearShows) counts.set(s.venueId, (counts.get(s.venueId) ?? 0) + 1)
  let mostPlayed: YearStats['mostPlayed'] = null
  for (const [venueId, count] of counts) {
    if (!mostPlayed || count > mostPlayed.count) mostPlayed = { venueId, count }
  }

  return {
    year,
    shows: yearShows.length,
    miles: Math.round(miles),
    mostPlayed,
    first: yearShows[0] ?? null,
    last: yearShows[yearShows.length - 1] ?? null,
  }
}

/** "May 4" from an ISO date, without timezone drift. */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
