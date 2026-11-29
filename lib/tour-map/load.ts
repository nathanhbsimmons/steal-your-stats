import fs from 'fs'
import path from 'path'
import { buildTourMapData } from './build-data'
import overrides from './venue-overrides.json'
import aliases from './venue-aliases.json'
import type { RawSetlist, TourMapData, VenueAlias, VenueOverride } from './types'

const CACHE_PATH = path.join(process.cwd(), '.cache', 'gd-setlists.json')

let memo: TourMapData | null = null

export function loadTourMapData(): TourMapData {
  if (memo) return memo
  const { setlists } = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8')) as { setlists: RawSetlist[] }
  memo = buildTourMapData(setlists, overrides as VenueOverride[], aliases as VenueAlias[])
  return memo
}
