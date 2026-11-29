import type { TourVenue } from './types'
import type { Positions } from './arcs'
import { toWorld } from './arcs'

export interface MapLabel {
  key: string
  text: string
  x: number
  z: number
  weight: number
  /** Every venue drawn at this point (a city-level spot can hold several). */
  venueIds: string[]
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * One label per map point for the year's venues, busiest first.
 * City-level stacks are named by city; hand-placed venue pins by venue, since several share a city.
 */
export function buildLabels(counts: Map<string, number>, venuesById: Map<string, TourVenue>, positions: Positions, width: number, height: number): MapLabel[] {
  const byPoint = new Map<string, MapLabel & { top: number }>()
  for (const [id, n] of counts) {
    const v = venuesById.get(id)
    const p = positions[id]
    if (!v || !p || n === 0) continue
    const key = `${v.precision}:${p[0]},${p[1]}`
    const text = v.precision === 'venue' ? v.name : v.city
    const hit = byPoint.get(key)
    if (hit) {
      hit.weight += n
      hit.venueIds.push(id)
      if (v.precision === 'venue' && n > hit.top) {
        hit.text = text
        hit.top = n
      }
      continue
    }
    const [x, z] = toWorld(p, width, height)
    byPoint.set(key, { key, text, x, z, weight: n, top: n, venueIds: [id] })
  }
  return [...byPoint.values()]
    .map(({ key, text, x, z, weight, venueIds }) => ({ key, text, x, z, weight, venueIds }))
    .sort((a, b) => b.weight - a.weight || a.text.localeCompare(b.text))
}

const GAP = 3

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP
}

/** Greedy placement in priority order: a label shows only if it clears every label already placed. */
export function placeLabels(rects: (Rect | null)[]): boolean[] {
  const placed: Rect[] = []
  return rects.map(r => {
    if (!r || placed.some(p => overlaps(p, r))) return false
    placed.push(r)
    return true
  })
}

// Points this close to the nearest hit count as the same spot (a city ring drawn over a venue pin).
const SAME_SPOT_PX = 4

/** Indices of the screen points at the spot nearest (x, y), if it is within `radius`; nearest first. */
export function pickNearest(points: ({ x: number; y: number } | null)[], x: number, y: number, radius: number): number[] {
  const hits = points
    .map((p, i) => (p ? { i, d: Math.hypot(p.x - x, p.y - y) } : null))
    .filter((h): h is { i: number; d: number } => !!h && h.d <= radius)
    .sort((a, b) => a.d - b.d)
  if (!hits.length) return []
  return hits.filter(h => h.d - hits[0].d <= SAME_SPOT_PX).map(h => h.i)
}
