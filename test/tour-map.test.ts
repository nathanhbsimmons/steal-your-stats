import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { buildTourMapData, MissingCoordsError } from '@/lib/tour-map/build-data'
import { haversineMiles } from '@/lib/tour-map/distance'
import { groupRuns } from '@/lib/tour-map/group-runs'
import { computeYearStats, showsForYear } from '@/lib/tour-map/year-stats'
import overrides from '@/lib/tour-map/venue-overrides.json'
import aliases from '@/lib/tour-map/venue-aliases.json'
import type { RawSetlist, TourShow, TourVenue, VenueAlias, VenueOverride } from '@/lib/tour-map/types'

function setlist(id: string, eventDate: string, venueId: string, coords?: { lat: number; long: number }): RawSetlist {
  return {
    id,
    eventDate,
    venue: { id: venueId, name: `V${venueId}`, city: { name: 'C', coords, country: { code: 'US', name: 'United States' } } },
    sets: { set: [{ song: [1, 2] }] },
  }
}

const show = (date: string, venueId: string): TourShow => ({ id: date + venueId, date, venueId, billedName: venueId, billedSlug: venueId, songCount: 0 })
const venue = (id: string, lat: number, lng: number) => ({ id, lat, lng }) as TourVenue

describe('haversineMiles', () => {
  it('SF to NYC is about 2,570 miles', () => {
    expect(haversineMiles({ lat: 37.7749, lng: -122.4194 }, { lat: 40.7128, lng: -74.006 })).toBeCloseTo(2570, -1)
  })
})

describe('groupRuns', () => {
  it('merges consecutive nights at the same venue only', () => {
    const stops = groupRuns([show('1977-05-07', 'a'), show('1977-05-08', 'a'), show('1977-05-09', 'b'), show('1977-05-10', 'a')])
    expect(stops.map(s => [s.venueId, s.dates.length])).toEqual([['a', 2], ['b', 1], ['a', 1]])
  })
})

describe('computeYearStats', () => {
  it('counts miles between runs, not within them', () => {
    const venues = new Map([['a', venue('a', 0, 0)], ['b', venue('b', 0, 1)]])
    const shows = [show('1970-01-01', 'a'), show('1970-01-02', 'a'), show('1970-01-03', 'b')]
    const stats = computeYearStats(1970, shows, venues)
    expect(stats.shows).toBe(3)
    expect(stats.miles).toBe(69)
    expect(stats.mostPlayed).toEqual({ venueId: 'a', count: 2 })
    expect(stats.first?.date).toBe('1970-01-01')
    expect(stats.last?.date).toBe('1970-01-03')
  })

  it('handles an empty year', () => {
    expect(computeYearStats(1975, [], new Map())).toMatchObject({ shows: 0, miles: 0, mostPlayed: null, first: null })
  })
})

describe('buildTourMapData', () => {
  const sample = [
    setlist('3', '05-07-2015', 'x', { lat: 1, long: 1 }),
    setlist('2', '08-05-1977', 'b', { lat: 42.44, long: -76.5 }),
    setlist('1', '07-04-1972', 'a', { lat: 51.5, long: -0.13 }),
  ]

  it('filters to 1965–1995 and sorts by date', () => {
    const data = buildTourMapData(sample, [])
    expect(data.shows.map(s => s.date)).toEqual(['1972-04-07', '1977-05-08'])
    expect(data.venues.every(v => v.precision === 'city')).toBe(true)
  })

  it('applies venue overrides', () => {
    const o: VenueOverride = { venueId: 'b', name: 'Barton Hall', lat: 42.446, lng: -76.48, address: '', source: '', confidence: 'high' }
    const b = buildTourMapData(sample, [o]).venues.find(v => v.id === 'b')
    expect(b).toMatchObject({ lat: 42.446, lng: -76.48, precision: 'venue' })
  })

  it('moves alias shows onto the canonical pin but keeps the billed name', () => {
    const a: VenueAlias = { venueId: 'a', canonicalId: 'b', reason: 'renamed' }
    const data = buildTourMapData(sample, [], [a])
    expect(data.venues.map(v => v.id)).toEqual(['b'])
    const london = data.shows.find(s => s.date === '1972-04-07')!
    expect(london).toMatchObject({ venueId: 'b', billedName: 'Va', billedSlug: 'va-c' })
  })

  it('throws when a show has no coordinates', () => {
    expect(() => buildTourMapData([setlist('9', '01-01-1980', 'z')], [])).toThrow(MissingCoordsError)
  })
})

describe('tour map data against the setlist cache', () => {
  const cachePath = path.join(process.cwd(), '.cache', 'gd-setlists.json')
  const { setlists } = JSON.parse(fs.readFileSync(cachePath, 'utf8')) as { setlists: RawSetlist[] }
  const data = buildTourMapData(setlists, overrides as VenueOverride[], aliases as VenueAlias[])
  const byId = new Map(data.venues.map(v => [v.id, v]))

  it('every override matches a venue in the data', () => {
    for (const o of overrides) expect(byId.has(o.venueId), o.name).toBe(true)
  })

  it('merged venues share one pin: Sam Boyd 14 shows, Carousel on the Fillmore West pin', () => {
    expect(data.shows.filter(s => s.venueId === '7bd62620')).toHaveLength(14)
    const carousel = data.shows.filter(s => s.billedName === 'Carousel Ballroom')
    expect(carousel.length).toBeGreaterThan(0)
    expect(carousel.every(s => s.venueId === '13d71555')).toBe(true)
    for (const a of aliases) expect(byId.has(a.venueId), a.reason).toBe(false)
  })

  it('Europe 72 runs Wembley 4/7 to the Lyceum 5/26 with 22 shows', () => {
    const eu = showsForYear(data.shows, 1972).filter(s => s.tour === "Europe '72")
    expect(eu).toHaveLength(22)
    expect(byId.get(eu[0].venueId)?.name).toBe('Wembley Empire Pool')
    expect(eu[0].date).toBe('1972-04-07')
    expect(byId.get(eu[21].venueId)?.name).toBe('Lyceum Ballroom')
    expect(eu[21].date).toBe('1972-05-26')
  })

  it('Cornell 5/8/77 is in Ithaca', () => {
    const cornell = data.shows.find(s => s.date === '1977-05-08')!
    expect(byId.get(cornell.venueId)).toMatchObject({ name: 'Barton Hall', city: 'Ithaca' })
  })

  it('places Giza 78, Honolulu 70 and Anchorage 80 at their real locations', () => {
    const at = (date: string) => byId.get(data.shows.find(s => s.date === date)!.venueId)!
    expect(at('1978-09-15')).toMatchObject({ city: 'Giza', countryCode: 'EG' })
    expect(at('1970-01-23').lng).toBeLessThan(-157)
    expect(at('1980-06-20').lat).toBeGreaterThan(61)
  })

  it('1975 has its four hiatus shows', () => {
    expect(showsForYear(data.shows, 1975)).toHaveLength(4)
  })

  it('every 1965-1995 show resolves to a venue with coordinates', () => {
    expect(data.shows.length).toBe(2331)
    for (const s of data.shows) expect(Number.isFinite(byId.get(s.venueId)?.lat), s.date).toBe(true)
  })

  it('1966 Bay Area shows spread across venue-precise points', () => {
    const sf1966 = showsForYear(data.shows, 1966).map(s => byId.get(s.venueId)!).filter(v => v.city === 'San Francisco')
    const points = new Set(sf1966.map(v => `${v.lat},${v.lng}`))
    expect(points.size).toBeGreaterThan(5)
  })
})
