import { groupRuns } from './group-runs'
import { buildLegs, type Leg } from './legs'
import { buildTimeline, type Timeline } from './playback'
import { computeYearStats, showsForYear } from './year-stats'
import type { TourShow, TourStop, TourVenue, YearStats } from './types'

/** Everything the map, player and table need for one year, derived once. */
export interface TourYear {
  year: number
  shows: TourShow[]
  stops: TourStop[]
  legs: Leg[]
  timeline: Timeline
  stats: YearStats
}

export function buildYear(allShows: TourShow[], venuesById: Map<string, TourVenue>, year: number, reducedMotion: boolean): TourYear {
  const shows = showsForYear(allShows, year)
  const stops = groupRuns(shows)
  return {
    year,
    shows,
    stops,
    legs: buildLegs(stops, venuesById),
    timeline: buildTimeline(stops, venuesById, reducedMotion),
    stats: computeYearStats(year, shows, venuesById, stops),
  }
}
