import fs from 'node:fs'
import path from 'node:path'
import { geoConicEqualArea, geoEqualEarth, geoStream, type GeoProjection, type GeoStream } from 'd3-geo'
import { feature, mesh } from 'topojson-client'
import land50 from 'world-atlas/land-50m.json'
import countries50 from 'world-atlas/countries-50m.json'
import states10 from 'us-atlas/states-10m.json'
import type { Positions, TourVenue } from './types'

export const PROJECTIONS = ['equal-earth', 'conic'] as const
export type ProjectionId = (typeof PROJECTIONS)[number]

export const MAP_WIDTH = 1000
export const MAP_HEIGHT = 560
const CLIP_MARGIN = 80
const MIN_STEP = 1
const DETAIL_STEP = 0.2
// Detailed lines are kept only near venues: grid cells of MASK_CELL units, grown by MASK_REACH cells (~1000 km).
const MASK_CELL = 20
const MASK_REACH = 3

export interface TourGeo {
  projection: ProjectionId
  width: number
  height: number
  land: number[][]
  borders: number[][]
  states: number[][]
  /** Centred on the map: x runs -width/2..width/2, y -height/2..height/2. Line layers use the same frame. */
  venues: Positions
  /** Local north at each venue as an angle (radians) from map-up, so the camera can turn a region north-up. */
  north: Record<string, number>
}

/** Detailed outlines near venues, coarse ones elsewhere. Replaces TourGeo's line layers once loaded. */
export type TourGeoDetail = Pick<TourGeo, 'projection' | 'land' | 'borders' | 'states'>

function makeProjection(id: ProjectionId): GeoProjection {
  return id === 'conic'
    ? geoConicEqualArea().parallels([25, 55]).rotate([63, 0])
    : geoEqualEarth().rotate([63, 0])
}

type Topology = Parameters<typeof mesh>[0]
type MeshObject = NonNullable<Parameters<typeof mesh>[1]>

const round = (n: number) => Math.round(n * 10) / 10

interface Layers { land: number[][]; borders: number[][]; states: number[][] }

function polylinesOf(object: Parameters<typeof geoStream>[0], projection: GeoProjection, minStep = MIN_STEP): number[][] {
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
      if (n && Math.hypot(px - line[n - 2], py - line[n - 1]) < minStep) return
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

// Projection and clipping work in 0..MAP_WIDTH space; output is centred so clients use it as world x/z directly.
const centreX = (x: number) => round(x - MAP_WIDTH / 2)
const centreY = (y: number) => round(y - MAP_HEIGHT / 2)
const centreLines = (lines: number[][]) => lines.map(l => l.map((n, i) => (i % 2 ? centreY(n) : centreX(n))))
const centreLayers = ({ land, borders, states }: Layers): Layers =>
  ({ land: centreLines(land), borders: centreLines(borders), states: centreLines(states) })

/** Splits polylines at the mask edge, keeping the runs whose points are inside (or outside) it. */
export function clipToMask(lines: number[][], inMask: (x: number, y: number) => boolean, keepInside: boolean): number[][] {
  const out: number[][] = []
  for (const l of lines) {
    let run: number[] = []
    for (let i = 0; i < l.length; i += 2) {
      if (inMask(l[i], l[i + 1]) === keepInside) {
        run.push(l[i], l[i + 1])
      } else {
        if (run.length >= 4) out.push(run)
        run = []
      }
    }
    if (run.length >= 4) out.push(run)
  }
  return out
}

export function venueMask(points: [number, number][], cell = MASK_CELL, reach = MASK_REACH) {
  const cells = new Set<string>()
  for (const [x, y] of points) {
    const cx = Math.floor(x / cell)
    const cy = Math.floor(y / cell)
    for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) cells.add(`${cx + dx},${cy + dy}`)
  }
  return (x: number, y: number) => cells.has(`${Math.floor(x / cell)},${Math.floor(y / cell)}`)
}

function fittedProjection(id: ProjectionId, venues: TourVenue[]): GeoProjection {
  const projection = makeProjection(id)
  projection.fitSize([MAP_WIDTH, MAP_HEIGHT], {
    type: 'MultiPoint',
    coordinates: venues.map(v => [v.lng, v.lat]),
  })
  projection.clipExtent([[-CLIP_MARGIN, -CLIP_MARGIN], [MAP_WIDTH + CLIP_MARGIN, MAP_HEIGHT + CLIP_MARGIN]])
  return projection
}

function layersOf(land: Topology, countries: Topology, states: Topology, projection: GeoProjection, minStep: number): Layers {
  return {
    land: polylinesOf(feature(land, land.objects.land), projection, minStep),
    borders: polylinesOf(mesh(countries, countries.objects.countries as MeshObject, (a, b) => a !== b), projection, minStep),
    states: polylinesOf(mesh(states, states.objects.states as MeshObject, (a, b) => a !== b), projection, minStep),
  }
}

const coarseLayers = (projection: GeoProjection) =>
  layersOf(land50 as unknown as Topology, countries50 as unknown as Topology, states10 as unknown as Topology, projection, MIN_STEP)

// The 10m files are 3+ MB each; read them from disk at build time rather than importing them as typed modules.
const readTopology = (pkgPath: string) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), 'node_modules', pkgPath), 'utf8')) as Topology

export function buildTourGeo(id: ProjectionId, venues: TourVenue[]): TourGeo {
  const projection = fittedProjection(id, venues)
  const positions: TourGeo['venues'] = {}
  const north: TourGeo['north'] = {}
  for (const v of venues) {
    const p = projection([v.lng, v.lat])
    const n = projection([v.lng, v.lat + 0.5])
    if (!p) continue
    positions[v.id] = [centreX(round(p[0])), centreY(round(p[1]))]
    if (n) north[v.id] = Math.round(Math.atan2(n[0] - p[0], p[1] - n[1]) * 100) / 100
  }

  return {
    projection: id,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    ...centreLayers(coarseLayers(projection)),
    venues: positions,
    north,
  }
}

export function buildTourGeoDetail(id: ProjectionId, venues: TourVenue[]): TourGeoDetail {
  const projection = fittedProjection(id, venues)
  const points = venues.map(v => projection([v.lng, v.lat])).filter((p): p is [number, number] => !!p)
  const inMask = venueMask(points)
  const coarse = coarseLayers(projection)
  const fine = layersOf(
    readTopology('world-atlas/land-10m.json'),
    readTopology('world-atlas/countries-10m.json'),
    states10 as unknown as Topology,
    projection,
    DETAIL_STEP,
  )
  const merge = (k: keyof Layers) => [...clipToMask(fine[k], inMask, true), ...clipToMask(coarse[k], inMask, false)]
  return { projection: id, ...centreLayers({ land: merge('land'), borders: merge('borders'), states: merge('states') }) }
}
