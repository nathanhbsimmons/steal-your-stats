import { boundsOf, frameNorthUp, type Frame } from './framing'
import { coreIndices, planShots, viewOptions, type Leg, type Region, type Shot, type ViewOption } from './legs'
import type { TourStop, TourVenue } from './types'

// Closest the automatic framing gets: a lone stop still shows its surroundings.
const MIN_HOME_DISTANCE = 30
const MIN_AWAY_DISTANCE = 90
// A main area narrower than this (map units, ~1000 km) is named after its busiest city instead of "North America".
const LOCAL_AREA = 60

export interface YearCamera {
  /** The year's main area: where the static view rests. */
  home: Frame
  /** Playback shots in stop order, each with the frame to fly to. */
  shots: (Shot & { frame: Frame })[]
  /** View menu entries, main area first, each with its frame. */
  views: (ViewOption & { frame: Frame })[]
}

export function planYearCamera({ stops, legs, anchors, north, venuesById, aspect, fallback }: {
  stops: TourStop[]
  legs: Leg[]
  /** Per stop: map position, or null when its venue has none. */
  anchors: ([number, number] | null)[]
  north: Record<string, number>
  venuesById: Map<string, TourVenue>
  aspect: number
  /** Used when the year has no placed home stops. */
  fallback: Frame
}): YearCamera {
  const regionAt: Region[] = []
  legs.forEach(l => { for (let i = l.from; i <= l.to; i++) regionAt[i] = l.region })
  const placed = stops.map((_, i) => i).filter(i => anchors[i])
  const frameOf = (idx: number[], minDistance: number) =>
    frameNorthUp(idx.map(i => anchors[i]!), idx.map(i => north[stops[i].venueId] ?? 0), aspect, minDistance)

  const homeIdx = placed.filter(i => regionAt[i] === 'home')
  const core = coreIndices(homeIdx.map(i => anchors[i]!), homeIdx.map(i => stops[i].dates.length)).map(k => homeIdx[k])
  const home = frameOf(core, MIN_HOME_DISTANCE) ?? fallback
  const wide = frameOf(homeIdx, MIN_HOME_DISTANCE) ?? home
  const all = frameOf(placed, MIN_HOME_DISTANCE) ?? wide
  const legFrame = (li: number) => frameOf(placed.filter(i => i >= legs[li].from && i <= legs[li].to), MIN_AWAY_DISTANCE) ?? home
  const frameFor = (key: string): Frame =>
    key === 'home' ? home : key === 'wide' ? wide : key === 'all' ? all : legFrame(Number(key.slice('leg:'.length)))

  const box = boundsOf(core.map(i => anchors[i]!))
  const inCore = (i: number) => {
    const p = anchors[i]
    return !!p && !!box && p[0] >= box.minX && p[0] <= box.maxX && p[1] >= box.minZ && p[1] <= box.maxZ
  }

  const nights = new Map<string, number>()
  for (const i of core) {
    const city = venuesById.get(stops[i].venueId)?.city ?? ''
    nights.set(city, (nights.get(city) ?? 0) + stops[i].dates.length)
  }
  const topCity = [...nights].sort((a, b) => b[1] - a[1])[0]?.[0]
  const local = !!box && Math.max(box.maxX - box.minX, box.maxZ - box.minZ) < LOCAL_AREA && !!topCity
  const views = viewOptions(legs, local ? `Around ${topCity}` : 'North America', local && core.length < homeIdx.length)

  return {
    home,
    shots: planShots(legs, inCore).map(s => ({ ...s, frame: frameFor(s.key) })),
    views: views.map(o => ({ ...o, frame: frameFor(o.key) })),
  }
}
