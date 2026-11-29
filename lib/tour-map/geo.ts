import { geoConicEqualArea, geoEqualEarth, geoStream, type GeoProjection, type GeoStream } from 'd3-geo'
import { feature, mesh } from 'topojson-client'
import land50 from 'world-atlas/land-50m.json'
import countries50 from 'world-atlas/countries-50m.json'
import states10 from 'us-atlas/states-10m.json'
import type { TourVenue } from './types'

export const PROJECTIONS = ['equal-earth', 'conic'] as const
export type ProjectionId = (typeof PROJECTIONS)[number]

export const MAP_WIDTH = 1000
export const MAP_HEIGHT = 560
const CLIP_MARGIN = 80
const MIN_STEP = 1

export interface TourGeo {
  projection: ProjectionId
  width: number
  height: number
  land: number[][]
  borders: number[][]
  states: number[][]
  venues: Record<string, [number, number]>
  /** Local north at each venue as an angle (radians) from map-up, so the camera can turn a region north-up. */
  north: Record<string, number>
}

function makeProjection(id: ProjectionId): GeoProjection {
  return id === 'conic'
    ? geoConicEqualArea().parallels([25, 55]).rotate([63, 0])
    : geoEqualEarth().rotate([63, 0])
}

type Topology = Parameters<typeof mesh>[0]
type MeshObject = NonNullable<Parameters<typeof mesh>[1]>

const round = (n: number) => Math.round(n * 10) / 10

function polylinesOf(object: Parameters<typeof geoStream>[0], projection: GeoProjection): number[][] {
  const lines: number[][] = []
  let line: number[] = []
  const flush = () => {
    if (line.length >= 4) lines.push(line)
    line = []
  }
  const sink: GeoStream = {
    point(x, y) {
      const px = round(x)
      const py = round(y)
      const n = line.length
      if (n && Math.hypot(px - line[n - 2], py - line[n - 1]) < MIN_STEP) return
      line.push(px, py)
    },
    lineStart: flush,
    lineEnd: flush,
    polygonStart() {},
    polygonEnd() {},
    sphere() {},
  }
  geoStream(object, projection.stream(sink))
  flush()
  return lines
}

export function polylinesToSegments(lines: number[][]): number[] {
  const out: number[] = []
  for (const l of lines) for (let i = 2; i < l.length; i += 2) out.push(l[i - 2], l[i - 1], l[i], l[i + 1])
  return out
}

export function buildTourGeo(id: ProjectionId, venues: TourVenue[]): TourGeo {
  const projection = makeProjection(id)
  projection.fitSize([MAP_WIDTH, MAP_HEIGHT], {
    type: 'MultiPoint',
    coordinates: venues.map(v => [v.lng, v.lat]),
  })
  projection.clipExtent([[-CLIP_MARGIN, -CLIP_MARGIN], [MAP_WIDTH + CLIP_MARGIN, MAP_HEIGHT + CLIP_MARGIN]])

  const landTopo = land50 as unknown as Topology
  const countriesTopo = countries50 as unknown as Topology
  const statesTopo = states10 as unknown as Topology

  const positions: TourGeo['venues'] = {}
  const north: TourGeo['north'] = {}
  for (const v of venues) {
    const p = projection([v.lng, v.lat])
    const n = projection([v.lng, v.lat + 0.5])
    if (!p) continue
    positions[v.id] = [round(p[0]), round(p[1])]
    if (n) north[v.id] = Math.round(Math.atan2(n[0] - p[0], p[1] - n[1]) * 100) / 100
  }

  return {
    projection: id,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    land: polylinesOf(feature(landTopo, landTopo.objects.land), projection),
    borders: polylinesOf(mesh(countriesTopo, countriesTopo.objects.countries as MeshObject, (a, b) => a !== b), projection),
    states: polylinesOf(mesh(statesTopo, statesTopo.objects.states as MeshObject, (a, b) => a !== b), projection),
    venues: positions,
    north,
  }
}
