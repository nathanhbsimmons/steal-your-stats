import { fromSetlistDate, slugifyVenue } from '@/lib/utils'
import type { RawSetlist, TourMapData, TourShow, TourVenue, VenueAlias, VenueOverride } from './types'

export const FIRST_YEAR = 1965
export const LAST_YEAR = 1995

export class MissingCoordsError extends Error {}

type RawVenue = RawSetlist['venue']

export function buildTourMapData(setlists: RawSetlist[], overrides: VenueOverride[], aliases: VenueAlias[] = []): TourMapData {
  const overrideById = new Map(overrides.map(o => [o.venueId, o]))
  const canonicalOf = new Map(aliases.map(a => [a.venueId, a.canonicalId]))

  // Cache is newest-first; reversing before a stable sort keeps same-date shows in setlist.fm's order.
  const inRange = [...setlists].reverse().filter(s => {
    const year = Number(fromSetlistDate(s.eventDate).slice(0, 4))
    return year >= FIRST_YEAR && year <= LAST_YEAR
  })

  const rawVenues = new Map<string, RawVenue>()
  for (const s of inRange) if (!rawVenues.has(s.venue.id)) rawVenues.set(s.venue.id, s.venue)

  const venues = new Map<string, TourVenue>()
  const missing: string[] = []
  const shows: TourShow[] = []

  for (const s of inRange) {
    const date = fromSetlistDate(s.eventDate)
    const venueId = canonicalOf.get(s.venue.id) ?? s.venue.id

    if (!venues.has(venueId)) {
      const v = rawVenues.get(venueId) ?? s.venue
      const o = overrideById.get(venueId)
      const coords = v.city.coords
      const pos = o ?? (coords && { lat: coords.lat, lng: coords.long })
      if (!pos) {
        missing.push(`${date} ${v.name}, ${v.city.name}`)
        continue
      }
      venues.set(venueId, {
        id: venueId,
        name: v.name,
        city: v.city.name,
        state: v.city.stateCode ?? v.city.state,
        country: v.city.country.name,
        countryCode: v.city.country.code,
        lat: pos.lat,
        lng: pos.lng,
        precision: o ? 'venue' : 'city',
        slug: slugifyVenue(v.name, v.city.name),
      })
    }

    shows.push({
      id: s.id,
      date,
      venueId,
      billedName: s.venue.name,
      billedSlug: slugifyVenue(s.venue.name, s.venue.city.name),
      tour: s.tour?.name,
      songCount: (s.sets?.set ?? []).reduce((n, set) => n + (set.song?.length ?? 0), 0),
    })
  }

  if (missing.length) throw new MissingCoordsError(`Shows missing coordinates:\n${missing.join('\n')}`)

  shows.sort((a, b) => a.date.localeCompare(b.date))
  return { venues: [...venues.values()], shows }
}
