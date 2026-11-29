'use client'

import React, { useEffect } from 'react'
import Link from 'next/link'
import { shortDate } from '@/lib/tour-map/year-stats'
import type { TourShow, TourVenue } from '@/lib/tour-map/types'

/**
 * Everything at one map spot for the selected year: each venue, then its shows linking to the show page.
 * City-level venues are flagged, since their dot marks the city, not the building.
 */
export function VenuePopover({ venueIds, venuesById, yearShows, onClose, ref }: {
  venueIds: string[]
  venuesById: Map<string, TourVenue>
  yearShows: TourShow[]
  onClose: () => void
  ref: React.Ref<HTMLDivElement>
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const venues = venueIds.map(id => venuesById.get(id)).filter((v): v is TourVenue => !!v)
  const title = venues.length === 1 ? venues[0].name : `${venues[0]?.city ?? 'Venues'} · ${venues.length} venues`

  return (
    <div
      ref={ref}
      className="tour-pop"
      role="dialog"
      aria-label={`Shows at ${title}`}
      tabIndex={-1}
    >
      <button type="button" className="tour-pop-close" onClick={onClose} aria-label="Close">×</button>
      {venues.map(v => {
        const shows = yearShows.filter(s => s.venueId === v.id)
        return (
          <section key={v.id}>
            <h3>
              {shows[0] ? <Link href={`/venues/${shows[0].billedSlug}`}>{v.name}</Link> : v.name}
            </h3>
            <p className="where">
              {v.city}
              {v.precision === 'city' ? ' · pinned at the city, not the building' : ''}
            </p>
            <ol>
              {shows.map(s => (
                <li key={s.id}>
                  <Link href={`/show/${s.date}`}>{shortDate(s.date)}</Link>
                  {s.billedName !== v.name && <span className="billed"> as {s.billedName}</span>}
                  {s.songCount > 0 && <span className="songs"> · {s.songCount} songs</span>}
                </li>
              ))}
            </ol>
          </section>
        )
      })}
    </div>
  )
}
