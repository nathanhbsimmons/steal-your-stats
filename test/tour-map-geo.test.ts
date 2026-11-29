import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { describe, expect, it } from 'vitest'
import { buildTourMapData } from '@/lib/tour-map/build-data'
import { buildArcSegments } from '@/lib/tour-map/arcs'
import { frameFor } from '@/lib/tour-map/framing'
import { buildTourGeo, MAP_HEIGHT, MAP_WIDTH, polylinesToSegments, PROJECTIONS } from '@/lib/tour-map/geo'
import overrides from '@/lib/tour-map/venue-overrides.json'
import aliases from '@/lib/tour-map/venue-aliases.json'
import type { RawSetlist, VenueAlias, VenueOverride } from '@/lib/tour-map/types'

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

  it('projects every venue inside the map frame', () => {
    expect(Object.keys(geo.venues)).toHaveLength(data.venues.length)
    for (const [x, y] of Object.values(geo.venues)) {
      expect(x).toBeGreaterThanOrEqual(-1)
      expect(x).toBeLessThanOrEqual(MAP_WIDTH + 1)
      expect(y).toBeGreaterThanOrEqual(-1)
      expect(y).toBeLessThanOrEqual(MAP_HEIGHT + 1)
    }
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

describe('buildArcSegments', () => {
  const positions = { a: [0, 0], b: [100, 0], c: [100, 0] } as Record<string, [number, number]>
  const stop = (venueId: string) => ({ venueId, dates: ['1977-05-08'] })

  it('lifts the arc to its peak midway and lands on both endpoints', () => {
    const seg = buildArcSegments([stop('a'), stop('b')], positions, 0, 0)
    const ys = seg.filter((_, i) => i % 3 === 1)
    expect(seg.slice(0, 3)).toEqual([0, 0, 0])
    expect(seg.slice(-3)).toEqual([100, 0, 0])
    expect(Math.max(...ys)).toBeCloseTo(35, 0)
  })

  it('draws nothing between two venues at the same point', () => {
    expect(buildArcSegments([stop('b'), stop('c')], positions, 0, 0)).toEqual([])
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
