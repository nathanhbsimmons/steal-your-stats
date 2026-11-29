#!/usr/bin/env node
// Writes lib/tour-map/venue-review.csv: every hand override plus anything in the
// setlist cache that looks wrong for the tour map. Fill the "verdict" column by hand;
// verdicts survive reruns (matched on kind + venue_id + venue, or kind + city for city-stack rows).
//
// Usage: node scripts/audit-tour-map.mjs

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const CACHE_PATH = path.join(ROOT, '.cache', 'gd-setlists.json')
const OVERRIDES_PATH = path.join(ROOT, 'lib', 'tour-map', 'venue-overrides.json')
const ALIASES_PATH = path.join(ROOT, 'lib', 'tour-map', 'venue-aliases.json')
const OUT_PATH = path.join(ROOT, 'lib', 'tour-map', 'venue-review.csv')
const OVERRIDE_MAX_KM = 30
const STACK_CONFLICT_KM = 0.5

// [minLat, maxLat, minLng, maxLng]; generous so only gross errors trip.
const COUNTRY_BOUNDS = {
  US: [18, 72, -170, -66], CA: [41, 84, -142, -52], GB: [49, 61, -9, 2], DE: [47, 55.5, 5.5, 15.5],
  FR: [41, 51.5, -5.5, 10], NL: [50.7, 53.7, 3.3, 7.3], DK: [54.5, 58, 8, 15.5], SE: [55, 69.5, 10.5, 24.5],
  ES: [35.5, 44, -9.5, 4.5], LU: [49.4, 50.2, 5.7, 6.6], EG: [22, 32, 24.5, 37], JM: [17.5, 18.7, -78.5, -76],
}

function km(a, b) {
  const r = d => (d * Math.PI) / 180
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}

const norm = s => s.toLowerCase().replace(/^the /, '').replace(/[^a-z0-9]/g, '')
const csv = v => (v === undefined || v === null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))

function parseCsv(text) {
  const rows = []
  let row = [], field = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else if (c !== '\r') field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}

const rowKey = r => (r[0] === 'city-stack' ? `${r[0]}|${r[3]}|${r[4]}|${r[5]}` : `${r[0]}|${r[1]}|${r[2]}`)
const previousVerdicts = new Map()
if (fs.existsSync(OUT_PATH)) {
  const [, ...prev] = parseCsv(fs.readFileSync(OUT_PATH, 'utf8'))
  for (const r of prev) if (r[10]) previousVerdicts.set(rowKey(r), r[10])
}

const { setlists } = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'))
const overrides = JSON.parse(fs.readFileSync(OVERRIDES_PATH, 'utf8'))
const aliases = JSON.parse(fs.readFileSync(ALIASES_PATH, 'utf8'))
const aliasIds = new Set(aliases.map(a => a.venueId))

const venues = new Map()
for (const s of setlists) {
  const year = Number(s.eventDate.slice(6))
  if (year < 1965 || year > 1995) continue
  const v = s.venue
  const entry = venues.get(v.id) ?? {
    id: v.id, name: v.name, city: v.city.name, state: v.city.stateCode ?? v.city.state ?? '',
    country: v.city.country.code, lat: v.city.coords?.lat, lng: v.city.coords?.long, shows: 0,
  }
  entry.shows++
  venues.set(v.id, entry)
}

const rows = []
const row = (kind, v, detail, lat = v.lat, lng = v.lng) =>
  rows.push([kind, v.id, v.name, v.city, v.state, v.country, v.shows, lat, lng, detail, ''])

for (const v of venues.values()) {
  if (v.lat === undefined) { row('missing-coords', v, 'no city coordinates in setlist.fm data'); continue }
  const b = COUNTRY_BOUNDS[v.country]
  if (!b) row('unknown-country', v, `no bounds defined for ${v.country}`)
  else if (v.lat < b[0] || v.lat > b[1] || v.lng < b[2] || v.lng > b[3]) row('outside-country', v, `coords outside ${v.country} bounds`)
}

const overrideIds = new Set()
for (const o of overrides) {
  overrideIds.add(o.venueId)
  const v = venues.get(o.venueId)
  if (!v) { rows.push(['override-unmatched', o.venueId, o.name, '', '', '', 0, o.lat, o.lng, 'venueId not found in 1965-1995 data', '']); continue }
  const d = km(v, o)
  const flag = d > OVERRIDE_MAX_KM ? ` | FAR from city coords (${d.toFixed(0)} km)` : ` | ${d.toFixed(1)} km from city coords`
  row('override', v, `${o.address} | ${o.confidence} | ${o.source}${o.note ? ` | ${o.note}` : ''}${flag}`, o.lat, o.lng)
}

const byCity = new Map()
for (const v of venues.values()) {
  const key = `${v.city}|${v.state}|${v.country}|${norm(v.name).slice(0, 8)}`
  byCity.set(key, [...(byCity.get(key) ?? []), v])
}
for (const group of byCity.values()) {
  if (group.length < 2) continue
  const names = group.map(g => `${g.name} [${g.id}]`).join(' / ')
  for (const v of group) row('possible-alias', v, `similar names in same city: ${names}`)
}

for (const a of aliases) {
  const v = venues.get(a.venueId)
  const c = venues.get(a.canonicalId)
  if (!v || !c) { rows.push(['alias-unmatched', a.venueId, '', '', '', '', 0, '', '', `alias or canonical id not in data: ${a.reason}`, '']); continue }
  row('alias', v, `merged into ${c.name} [${c.id}]: ${a.reason}`)
}

const sameSpot = new Map()
for (const o of overrides) sameSpot.set(`${o.lat},${o.lng}`, [...(sameSpot.get(`${o.lat},${o.lng}`) ?? []), o.name])
for (const [spot, names] of sameSpot) {
  if (names.length > 1) rows.push(['same-building', '', names.join(' / '), '', '', '', '', ...spot.split(','), 'overrides share one location (renamed venue)', ''])
}

const cityVenueCounts = new Map()
for (const v of venues.values()) {
  if (overrideIds.has(v.id) || aliasIds.has(v.id)) continue
  const key = `${v.lat},${v.lng}`
  cityVenueCounts.set(key, [...(cityVenueCounts.get(key) ?? []), v])
}
for (const group of cityVenueCounts.values()) {
  if (group.length < 5) continue
  const total = group.reduce((n, v) => n + v.shows, 0)
  const near = overrides.filter(o => km(group[0], o) < STACK_CONFLICT_KM).map(o => o.name)
  const conflict = near.length ? ` | CONFLICT: within ${STACK_CONFLICT_KM} km of override pin ${near.join(', ')}` : ''
  rows.push(['city-stack', '', `${group.length} venues`, group[0].city, group[0].state, group[0].country, total, group[0].lat, group[0].lng, `venues still sharing city-level coordinates (no override)${conflict}`, ''])
}

for (const r of rows) r[10] = previousVerdicts.get(rowKey(r)) ?? r[10]

const header = ['kind', 'venue_id', 'venue', 'city', 'state', 'country', 'shows', 'lat', 'lng', 'detail', 'verdict']
fs.writeFileSync(OUT_PATH, [header, ...rows].map(r => r.map(csv).join(',')).join('\n') + '\n')

const counts = rows.reduce((m, r) => ({ ...m, [r[0]]: (m[r[0]] ?? 0) + 1 }), {})
const pending = rows.filter(r => !r[10]).length
console.log(`${pending} rows still need a verdict`)
console.log(`wrote ${rows.length} rows to ${path.relative(ROOT, OUT_PATH)}`, counts)
