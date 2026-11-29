import type { TourStop } from './types'

export const ARC_LIFT = 0.35
export const ARC_MIN_HEIGHT = 0.6
export const ARC_MAX_HEIGHT = 140

export type Positions = Record<string, [number, number]>

export function toWorld([x, y]: [number, number], width: number, height: number): [number, number] {
  return [x - width / 2, y - height / 2]
}

export interface ArcGeometry {
  /** Flat [x,y,z, x,y,z, ...] segment pairs, hops in date order. */
  points: number[]
  /** Per stop: [first segment, segment count] of the hop arriving there. Stop 0 and same-place hops have none. */
  ranges: [number, number][]
  /** Per stop: world position on the map, or null when the venue has no position. */
  anchors: ([number, number] | null)[]
}

export function arcLift(dist: number): number {
  return Math.min(ARC_MAX_HEIGHT, Math.max(ARC_MIN_HEIGHT, dist * ARC_LIFT))
}

/** Point t (0..1) along the lifted arc from a to b. */
export function arcPoint(a: [number, number], b: [number, number], t: number): [number, number, number] {
  const lift = arcLift(Math.hypot(b[0] - a[0], b[1] - a[1]))
  return [a[0] + (b[0] - a[0]) * t, 4 * lift * t * (1 - t), a[1] + (b[1] - a[1]) * t]
}

export function buildArcs(stops: TourStop[], positions: Positions, width: number, height: number): ArcGeometry {
  const points: number[] = []
  const anchors = stops.map(s => (positions[s.venueId] ? toWorld(positions[s.venueId], width, height) : null))
  const ranges: [number, number][] = stops.map(() => [0, 0])
  for (let i = 1; i < stops.length; i++) {
    const a = anchors[i - 1]
    const b = anchors[i]
    const first = points.length / 6
    ranges[i] = [first, 0]
    if (!a || !b) continue
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (dist === 0) continue
    const samples = Math.min(48, Math.max(8, Math.round(dist / 4)))
    let prev = arcPoint(a, b, 0)
    for (let s = 1; s <= samples; s++) {
      const next = arcPoint(a, b, s / samples)
      points.push(...prev, ...next)
      prev = next
    }
    ranges[i] = [first, samples]
  }
  return { points, ranges, anchors }
}

/** Flat [x,y,z, x,y,z, ...] segment pairs for every hop between consecutive stops. */
export function buildArcSegments(stops: TourStop[], positions: Positions, width: number, height: number): number[] {
  return buildArcs(stops, positions, width, height).points
}

export function polylinesToSegments(lines: number[][]): number[] {
  const out: number[] = []
  for (const l of lines) for (let i = 2; i < l.length; i += 2) out.push(l[i - 2], l[i - 1], l[i], l[i + 1])
  return out
}
