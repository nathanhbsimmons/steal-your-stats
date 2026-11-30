import React from 'react'
import Link from 'next/link'
import type { TourShow, TourVenue } from '@/lib/tour-map/types'

function formatPlace(v: TourVenue): string {
  const showState = v.state && (v.countryCode === 'US' || v.countryCode === 'CA')
  return `${v.city}${showState ? `, ${v.state}` : ''}, ${v.country}`
}

export function TourTable({ shows, venuesById }: { shows: TourShow[]; venuesById: Map<string, TourVenue> }) {
  return (
    <table className="tbl">
      <thead>
        <tr>
          <th>Date</th>
          <th>Venue</th>
          <th>City</th>
          <th>Tour</th>
        </tr>
      </thead>
      <tbody>
        {shows.map(s => {
          const v = venuesById.get(s.venueId)
          return (
            <tr key={s.id}>
              <td className="num" style={{ whiteSpace: 'nowrap' }}><Link href={`/show/${s.date}`}>{s.date}</Link></td>
              <td><Link href={`/venues/${s.billedSlug}`} className="tbl-title">{s.billedName}</Link></td>
              <td>{v ? formatPlace(v) : ''}</td>
              <td>{s.tour ?? ''}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
