export interface RawSetlist {
  id: string
  eventDate: string
  venue: {
    id: string
    name: string
    city: {
      name: string
      state?: string
      stateCode?: string
      coords?: { lat: number; long: number }
      country: { code: string; name: string }
    }
  }
  tour?: { name: string }
  sets?: { set?: Array<{ song?: unknown[] }> }
}

export interface VenueOverride {
  venueId: string
  name: string
  lat: number
  lng: number
  address: string
  source: string
  confidence: 'high' | 'medium' | 'low'
  note?: string
}

export interface VenueAlias {
  venueId: string
  canonicalId: string
  reason: string
}

/** Map positions keyed by venue id, centred on the map (0,0 is the middle). */
export type Positions = Record<string, [number, number]>

export interface TourVenue {
  id: string
  name: string
  city: string
  state?: string
  country: string
  countryCode: string
  lat: number
  lng: number
  precision: 'venue' | 'city'
  slug: string
}

export interface TourShow {
  id: string
  date: string
  venueId: string
  billedName: string
  billedSlug: string
  tour?: string
  songCount: number
}

export interface TourMapData {
  venues: TourVenue[]
  shows: TourShow[]
}

export interface TourStop {
  venueId: string
  dates: string[]
}

export interface YearStats {
  year: number
  shows: number
  miles: number
  mostPlayed: { venueId: string; count: number } | null
  first: TourShow | null
  last: TourShow | null
}
