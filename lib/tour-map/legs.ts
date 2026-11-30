import type { TourStop, TourVenue } from './types'

export type Region = 'home' | 'europe' | 'egypt' | 'hawaii' | 'alaska' | 'jamaica'

const EUROPE = new Set(['GB', 'IE', 'FR', 'DE', 'NL', 'BE', 'LU', 'DK', 'SE', 'NO', 'ES', 'IT', 'CH', 'AT'])
const REGION_LABEL: Record<Region, string> = {
  home: 'North America',
  europe: 'Europe',
  egypt: 'Egypt',
  hawaii: 'Hawaii',
  alaska: 'Alaska',
  jamaica: 'Jamaica',
}
const COUNTRY_LABEL: Record<string, string> = { GB: 'UK', FR: 'France', DE: 'Germany', NL: 'Netherlands', DK: 'Denmark', ES: 'Spain', SE: 'Sweden' }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Home is the mainland US and Canada; everything the band flew to is an away region. */
export function regionOf(v: TourVenue): Region {
  if (EUROPE.has(v.countryCode)) return 'europe'
  if (v.countryCode === 'EG') return 'egypt'
  if (v.countryCode === 'JM') return 'jamaica'
  if (v.countryCode === 'US' && v.lng < -150 && v.lat < 30) return 'hawaii'
  if (v.countryCode === 'US' && v.lat > 51) return 'alaska'
  return 'home'
}

export interface Leg {
  region: Region
  /** First and last stop index, inclusive. */
  from: number
  to: number
  label: string
}

function monthSpan(first: string, last: string): string {
  const a = MONTHS[Number(first.slice(5, 7)) - 1]
  const b = MONTHS[Number(last.slice(5, 7)) - 1]
  return a === b ? a : `${a}–${b}`
}

/** Consecutive stops in the same region. A single European country is named instead of "Europe". */
export function buildLegs(stops: TourStop[], venuesById: Map<string, TourVenue>): Leg[] {
  const legs: Leg[] = []
  stops.forEach((stop, i) => {
    const v = venuesById.get(stop.venueId)
    const region = v ? regionOf(v) : 'home'
    const prev = legs[legs.length - 1]
    if (prev && prev.region === region) prev.to = i
    else legs.push({ region, from: i, to: i, label: '' })
  })
  for (const leg of legs) {
    const countries = new Set(stops.slice(leg.from, leg.to + 1).map(s => venuesById.get(s.venueId)?.countryCode))
    const only = countries.size === 1 ? [...countries][0] : undefined
    const name = leg.region === 'europe' && only && COUNTRY_LABEL[only] ? COUNTRY_LABEL[only] : REGION_LABEL[leg.region]
    const last = stops[leg.to].dates
    leg.label = `${name} · ${monthSpan(stops[leg.from].dates[0], last[last.length - 1])}`
  }
  return legs
}

/**
 * Indices of the points that hold at least `share` of the total weight, found by repeatedly
 * dropping the point farthest from the weighted centre. Keeps one-off trips from widening the frame.
 */
export function coreIndices(points: [number, number][], weights: number[], share = 0.85): number[] {
  const keep = points.map((_, i) => i)
  const total = weights.reduce((a, b) => a + b, 0)
  let kept = total
  while (keep.length > 1) {
    let cx = 0, cz = 0
    for (const i of keep) {
      cx += points[i][0] * weights[i]
      cz += points[i][1] * weights[i]
    }
    cx /= kept
    cz /= kept
    let far = 0
    for (let k = 1; k < keep.length; k++) {
      const d = Math.hypot(points[keep[k]][0] - cx, points[keep[k]][1] - cz)
      const dFar = Math.hypot(points[keep[far]][0] - cx, points[keep[far]][1] - cz)
      if (d > dFar) far = k
    }
    if (kept - weights[keep[far]] < share * total) break
    kept -= weights[keep[far]]
    keep.splice(far, 1)
  }
  return keep
}

const MIN_HOME_RUN = 3

export type ShotKey = 'home' | 'wide' | `leg:${number}`

export interface Shot {
  key: ShotKey
  from: number
  to: number
}

/**
 * Splits the year into camera shots: away legs get their own framing, home stops inside the core
 * frame use it, and home stops outside it widen to every home stop of the year.
 */
export function planShots(legs: Leg[], inCore: (stop: number) => boolean): Shot[] {
  const shots: Shot[] = []
  legs.forEach((leg, li) => {
    for (let i = leg.from; i <= leg.to; i++) {
      const key: ShotKey = leg.region !== 'home' ? `leg:${li}` : inCore(i) ? 'home' : 'wide'
      const prev = shots[shots.length - 1]
      if (prev && prev.key === key) prev.to = i
      else shots.push({ key, from: i, to: i })
    }
  })
  // A brief return to the core between two trips outside it isn't worth two camera moves.
  for (let k = 1; k < shots.length - 1; k++) {
    const [a, b, c] = [shots[k - 1], shots[k], shots[k + 1]]
    if (b.key === 'home' && a.key === 'wide' && c.key === 'wide' && b.to - b.from + 1 < MIN_HOME_RUN) {
      a.to = c.to
      shots.splice(k, 2)
      k--
    }
  }
  return shots
}

export type ViewKey = ShotKey | 'all'

export interface ViewOption {
  key: ViewKey
  label: string
}

/**
 * Camera views offered for a year: the main area first (the default), then wider framings, then each
 * away leg. `offerWide` adds all of North America; worth it only when the main area is local (the Bay
 * in 1966), since a continent-wide main area differs from it by a stop or two.
 */
export function viewOptions(legs: Leg[], homeLabel: string, offerWide: boolean): ViewOption[] {
  const away = legs.map((leg, i) => ({ leg, i })).filter(({ leg }) => leg.region !== 'home')
  const options: ViewOption[] = [{ key: 'home', label: homeLabel }]
  if (offerWide) options.push({ key: 'wide', label: away.length ? 'All of North America' : 'Whole year' })
  if (away.length) options.push({ key: 'all', label: 'Whole year' })
  for (const { leg, i } of away) options.push({ key: `leg:${i}`, label: leg.label })
  return options
}
