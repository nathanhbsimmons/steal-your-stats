import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { describe, expect, it } from 'vitest'
import { buildTourMapData } from '@/lib/tour-map/build-data'
import { buildArcs, polylinesToSegments } from '@/lib/tour-map/arcs'
import { buildTimeline, locate, trailStrength } from '@/lib/tour-map/playback'
import { frameFor } from '@/lib/tour-map/framing'
import { planYearCamera } from '@/lib/tour-map/camera-plan'
import { buildYear } from '@/lib/tour-map/year'
import { buildLabels, pickNearest, placeLabels } from '@/lib/tour-map/labels'
import { buildTourGeo, buildTourGeoDetail, clipToMask, MAP_HEIGHT, MAP_WIDTH, PROJECTIONS, venueMask } from '@/lib/tour-map/geo'
import overrides from '@/lib/tour-map/venue-overrides.json'
import aliases from '@/lib/tour-map/venue-aliases.json'
import type { RawSetlist, TourVenue, VenueAlias, VenueOverride } from '@/lib/tour-map/types'

const { setlists } = JSON.parse(fs.readFileSync(path.join(process.cwd(), '.cache', 'gd-setlists.json'), 'utf8')) as { setlists: RawSetlist[] }
const data = buildTourMapData(setlists, overrides as VenueOverride[], aliases as VenueAlias[])
const idOf = (name: string) => data.venues.find(v => v.name === name)!.id

describe('polylinesToSegments', () => {
  it('turns each polyline into consecutive segments', () => {
    expect(polylinesToSegments([[0, 0, 1, 1, 2, 0], [5, 5, 6, 6]])).toEqual([0, 0, 1, 1, 1, 1, 2, 0, 5, 5, 6, 6])
  })
})

describe.each(PROJECTIONS)('buildTourGeo(%s)', projection => {
  const geo = buildTourGeo(projection, data.venues)

  it('projects every venue inside the map frame, centred on the origin', () => {
    expect(Object.keys(geo.venues)).toHaveLength(data.venues.length)
    for (const [x, y] of Object.values(geo.venues)) {
      expect(Math.abs(x)).toBeLessThanOrEqual(MAP_WIDTH / 2 + 1)
      expect(Math.abs(y)).toBeLessThanOrEqual(MAP_HEIGHT / 2 + 1)
    }
  })

  it('centres the land lines in the same frame as the venues', () => {
    const xs = geo.land.flatMap(l => l.filter((_, i) => i % 2 === 0))
    expect(Math.min(...xs)).toBeLessThan(0)
    expect(Math.max(...xs)).toBeGreaterThan(0)
    expect(Math.max(...xs.map(Math.abs))).toBeLessThanOrEqual(MAP_WIDTH / 2 + 81)
  })

  it('keeps real geography: Honolulu west of SF, London east of Ithaca, Anchorage north of SF', () => {
    const at = (name: string) => geo.venues[idOf(name)]
    expect(at('Honolulu Civic Auditorium')[0]).toBeLessThan(at('Winterland Arena')[0])
    expect(at('Wembley Empire Pool')[0]).toBeGreaterThan(at('Barton Hall')[0])
    expect(at('West Anchorage High School Auditorium')[1]).toBeLessThan(at('Winterland Arena')[1])
  })

  it('stays within the geometry size budget', () => {
    expect(geo.land.length).toBeGreaterThan(100)
    expect(geo.states.length).toBeGreaterThan(40)
    const gz = zlib.gzipSync(JSON.stringify(geo)).length
    expect(gz).toBeLessThan(90_000)
  })
})

describe('clipToMask', () => {
  const inside = (x: number) => x < 10

  it('splits a line where it leaves the mask and drops runs shorter than a segment', () => {
    const line = [0, 0, 5, 0, 15, 0, 20, 0, 8, 0, 9, 0]
    expect(clipToMask([line], inside, true)).toEqual([[0, 0, 5, 0], [8, 0, 9, 0]])
    expect(clipToMask([line], inside, false)).toEqual([[15, 0, 20, 0]])
  })
})

describe('venueMask', () => {
  it('covers the cells around each venue and nothing far away', () => {
    const inMask = venueMask([[100, 100]], 20, 1)
    expect(inMask(100, 100)).toBe(true)
    expect(inMask(81, 119)).toBe(true)
    expect(inMask(139, 100)).toBe(true)
    expect(inMask(140, 100)).toBe(false)
    expect(inMask(500, 500)).toBe(false)
  })
})

describe('buildTourGeoDetail(conic)', () => {
  const coarse = buildTourGeo('conic', data.venues)
  const detail = buildTourGeoDetail('conic', data.venues)

  it('adds detail without blowing the lazy-load budget', () => {
    const points = (g: { land: number[][] }) => g.land.reduce((n, l) => n + l.length / 2, 0)
    expect(points(detail)).toBeGreaterThan(points(coarse) * 2)
    expect(zlib.gzipSync(JSON.stringify(detail)).length).toBeLessThan(250_000)
  })
})

describe('buildArcs geometry', () => {
  const positions = { a: [0, 0], b: [100, 0], c: [100, 0] } as Record<string, [number, number]>
  const stop = (venueId: string) => ({ venueId, dates: ['1977-05-08'] })

  it('lifts the arc to its peak midway and lands on both endpoints', () => {
    const seg = buildArcs([stop('a'), stop('b')], positions).points
    const ys = seg.filter((_, i) => i % 3 === 1)
    expect(seg.slice(0, 3)).toEqual([0, 0, 0])
    expect(seg.slice(-3)).toEqual([100, 0, 0])
    expect(Math.max(...ys)).toBeCloseTo(35, 0)
  })

  it('draws nothing between two venues at the same point', () => {
    expect(buildArcs([stop('b'), stop('c')], positions).points).toEqual([])
  })
})

describe('planYearCamera', () => {
  const geo = buildTourGeo('conic', data.venues)
  const byId = new Map(data.venues.map(v => [v.id, v]))
  const fallback = { cx: 0, cz: 0, distance: 999 }
  const plan = (year: number) => {
    const y = buildYear(data.shows, byId, year, false)
    const camera = planYearCamera({
      stops: y.stops, legs: y.legs, anchors: buildArcs(y.stops, geo.venues).anchors, north: geo.north, venuesById: byId, aspect: 1.6, fallback,
    })
    return { y, camera }
  }

  it('names a local main area after its busiest city and offers the wider year', () => {
    const { camera } = plan(1966)
    expect(camera.views.map(v => v.label)).toEqual(['Around San Francisco', 'Whole year'])
    expect(camera.views[0].frame).toBe(camera.home)
    expect(camera.views[1].frame.distance).toBeGreaterThan(camera.home.distance)
  })

  it('gives each 1972 view its own frame, with Europe east of the main area', () => {
    const { camera } = plan(1972)
    expect(camera.views.map(v => v.label)).toEqual(['North America', 'Whole year', 'Europe · Apr–May'])
    expect(camera.home).not.toBe(fallback)
    const europe = camera.views[2]
    expect(europe.frame.cx).toBeGreaterThan(camera.home.cx)
    expect(camera.shots.find(s => s.key === europe.key)?.frame).toEqual(europe.frame)
  })

  it('covers every stop with one shot, in order', () => {
    const { y, camera } = plan(1972)
    expect(camera.shots[0].from).toBe(0)
    expect(camera.shots[camera.shots.length - 1].to).toBe(y.stops.length - 1)
    camera.shots.slice(1).forEach((s, k) => expect(s.from).toBe(camera.shots[k].to + 1))
  })

  it('offers only the main area when the year never leaves it', () => {
    expect(plan(1967).camera.views).toHaveLength(1)
  })
})

describe('frameFor', () => {
  it('centres on the bounding box and backs off further for wider spans', () => {
    const narrow = frameFor([[0, 0], [10, 10]], 1.6)!
    const wide = frameFor([[0, 0], [400, 10]], 1.6)!
    expect(narrow).toMatchObject({ cx: 5, cz: 5 })
    expect(wide.distance).toBeGreaterThan(narrow.distance * 10)
  })

  it('returns null for no points', () => {
    expect(frameFor([], 1)).toBeNull()
  })
})

describe('buildLabels', () => {
  const venue = (id: string, name: string, city: string, precision: TourVenue['precision']): TourVenue =>
    ({ id, name, city, country: 'United States', countryCode: 'US', lat: 0, lng: 0, precision, slug: id })
  const venues = [
    venue('a', 'Winterland', 'San Francisco', 'venue'),
    venue('b', 'Fillmore West', 'San Francisco', 'venue'),
    venue('c', 'Civic Center', 'Hartford', 'city'),
    venue('d', 'Bushnell', 'Hartford', 'city'),
  ]
  const byId = new Map(venues.map(v => [v.id, v]))
  const positions = { a: [10, 10], b: [12, 10], c: [50, 50], d: [50, 50] } as Record<string, [number, number]>

  it('names venue pins by venue and city stacks once by city, busiest first', () => {
    const labels = buildLabels(new Map([['a', 2], ['b', 1], ['c', 3], ['d', 1]]), byId, positions)
    expect(labels.map(l => [l.text, l.weight])).toEqual([['Hartford', 4], ['Winterland', 2], ['Fillmore West', 1]])
  })

  it('keeps every venue drawn at a shared city point for the popover', () => {
    const labels = buildLabels(new Map([['c', 3], ['d', 1]]), byId, positions)
    expect(labels[0].venueIds.sort()).toEqual(['c', 'd'])
  })

  it('skips venues with no shows this year', () => {
    expect(buildLabels(new Map([['a', 0]]), byId, positions)).toEqual([])
  })
})

describe('placeLabels', () => {
  it('keeps earlier labels and hides later ones that would overlap them', () => {
    const r = (x: number, y: number) => ({ x, y, w: 40, h: 12 })
    expect(placeLabels([r(0, 0), r(20, 5), null, r(0, 30)])).toEqual([true, false, false, true])
  })
})

describe('buildArcs', () => {
  it('records which segments belong to the hop into each stop, with none for repeat venues', () => {
    const stops = [
      { venueId: 'a', dates: ['1972-01-01'] },
      { venueId: 'b', dates: ['1972-01-02'] },
      { venueId: 'c', dates: ['1972-01-03'] },
      { venueId: 'b2', dates: ['1972-01-04'] },
    ]
    const positions = { a: [0, 0], b: [100, 0], c: [100, 100], b2: [100, 100] } as Record<string, [number, number]>
    const { points, ranges, anchors } = buildArcs(stops, positions)
    const [, nB] = ranges[1]
    expect(ranges[0]).toEqual([0, 0])
    expect(ranges[1][0]).toBe(0)
    expect(ranges[2][0]).toBe(nB)
    expect(ranges[3]).toEqual([ranges[2][0] + ranges[2][1], 0])
    expect(points.length / 6).toBe(ranges[1][1] + ranges[2][1])
    expect(anchors[3]).toEqual([100, 100])
  })
})

describe('playback timeline', () => {
  const v = (id: string, lat: number, lng: number) =>
    ({ id, name: id, city: id, country: 'United States', countryCode: 'US', lat, lng, precision: 'city', slug: id }) as TourVenue
  const venues = new Map([v('sf', 37.77, -122.42), v('ny', 40.71, -74.0)].map(x => [x.id, x]))
  const stops = [
    { venueId: 'sf', dates: ['1972-01-01', '1972-01-02', '1972-01-03'] },
    { venueId: 'ny', dates: ['1972-01-10'] },
  ]

  it('gives a three-night run a longer stay and a cross-country hop a longer flight', () => {
    const { entries, total } = buildTimeline(stops, venues)
    expect(entries[0].arrive).toBe(0)
    expect(entries[0].end).toBeGreaterThan(700)
    const hop = entries[1].arrive - entries[1].start
    expect(hop).toBeGreaterThan(900)
    expect(hop).toBeLessThanOrEqual(1400)
    expect(total).toBe(entries[1].end)
  })

  it('skips the drawing animation under reduced motion', () => {
    const { entries } = buildTimeline(stops, venues, true)
    expect(entries[1].arrive - entries[1].start).toBe(0)
  })

  it('locates the playhead mid-hop and mid-stay', () => {
    const tl = buildTimeline(stops, venues)
    const e = tl.entries[1]
    expect(locate(tl, (e.start + e.arrive) / 2)).toMatchObject({ index: 1, hop: 0.5, dwell: 0 })
    expect(locate(tl, 0)).toMatchObject({ index: 0, hop: 1 })
    expect(locate(tl, tl.total + 50)).toMatchObject({ index: 1, hop: 1, dwell: 1 })
    expect(locate({ entries: [], total: 0 }, 0)).toBeNull()
  })

  it('keeps recent hops bold and fades old ones to a floor', () => {
    expect(trailStrength(0)).toBe(1)
    expect(trailStrength(5)).toBe(1)
    expect(trailStrength(8)).toBeLessThan(1)
    expect(trailStrength(100)).toBeCloseTo(0.12)
  })
})

describe('pickNearest', () => {
  it('returns nothing outside the radius', () => {
    expect(pickNearest([{ x: 100, y: 100 }], 0, 0, 10)).toEqual([])
  })

  it('picks the nearest point and anything stacked on the same spot, nearest first', () => {
    const pts = [{ x: 20, y: 0 }, { x: 3, y: 0 }, null, { x: 5, y: 1 }]
    expect(pickNearest(pts, 0, 0, 22)).toEqual([1, 3])
  })
})
