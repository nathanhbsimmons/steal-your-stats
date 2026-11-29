import { fromSetlistDate, slugifyVenue } from '@/lib/utils'
import type { RawSetlist, TourMapData, TourShow, TourVenue, VenueOverride } from './types'

export const FIRST_YEAR = 1965
export const LAST_YEAR = 1995

export class MissingCoordsError extends Error {}

export function buildTourMapData(setlists: RawSetlist[], overrides: VenueOverride[]): TourMapData {
  const overrideById = new Map(overrides.map(o => [o.venueId, o]))
  const venues = new Map<string, TourVenue>()
  const shows: TourShow[] = []
  const missing: string[] = []

  for (const s of [...setlists].reverse()) {
    const date = fromSetlistDate(s.eventDate)
    const year = Number(date.slice(0, 4))
    if (year < FIRST_YEAR || year > LAST_YEAR) continue

    const v = s.venue
    if (!venues.has(v.id)) {
      const o = overrideById.get(v.id)
      const coords = v.city.coords
      if (!o && !coords) {
        missing.push(`${date} ${v.name}, ${v.city.name}`)
        continue
      }
      venues.set(v.id, {
        id: v.id,
        name: v.name,
        city: v.city.name,
        state: v.city.stateCode ?? v.city.state,
        country: v.city.country.name,
        countryCode: v.city.country.code,
        lat: o ? o.lat : coords!.lat,
        lng: o ? o.lng : coords!.long,
        precision: o ? 'venue' : 'city',
        slug: slugifyVenue(v.name, v.city.name),
      })
    }

    shows.push({
      id: s.id,
      date,
      venueId: v.id,
      tour: s.tour?.name,
      songCount: (s.sets?.set ?? []).reduce((n, set) => n + (set.song?.length ?? 0), 0),
    })
  }

  if (missing.length) throw new MissingCoordsError(`Shows missing coordinates:\n${missing.join('\n')}`)

  // Cache is newest-first; reversing before a stable sort keeps same-date shows in setlist.fm's order.
  shows.sort((a, b) => a.date.localeCompare(b.date))

  return { venues: [...venues.values()], shows }
}
