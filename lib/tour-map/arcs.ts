import type { TourStop } from './types'

export const ARC_LIFT = 0.35
export const ARC_MIN_HEIGHT = 0.6
export const ARC_MAX_HEIGHT = 140

export type Positions = Record<string, [number, number]>

export function toWorld([x, y]: [number, number], width: number, height: number): [number, number] {
  return [x - width / 2, y - height / 2]
}

/** Flat [x,y,z, x,y,z, ...] segment pairs for every hop between consecutive stops. */
export function buildArcSegments(stops: TourStop[], positions: Positions, width: number, height: number): number[] {
  const out: number[] = []
  for (let i = 1; i < stops.length; i++) {
    const a = positions[stops[i - 1].venueId]
    const b = positions[stops[i].venueId]
    if (!a || !b) continue
    const [ax, az] = toWorld(a, width, height)
    const [bx, bz] = toWorld(b, width, height)
    const dist = Math.hypot(bx - ax, bz - az)
    if (dist === 0) continue
    const lift = Math.min(ARC_MAX_HEIGHT, Math.max(ARC_MIN_HEIGHT, dist * ARC_LIFT))
    const samples = Math.min(48, Math.max(8, Math.round(dist / 4)))
    let px = ax, py = 0, pz = az
    for (let s = 1; s <= samples; s++) {
      const t = s / samples
      const x = ax + (bx - ax) * t
      const z = az + (bz - az) * t
      const y = 4 * lift * t * (1 - t)
      out.push(px, py, pz, x, y, z)
      px = x; py = y; pz = z
    }
  }
  return out
}
