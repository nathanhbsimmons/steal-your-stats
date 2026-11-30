import type { Metadata } from 'next'
import Link from 'next/link'
import { loadTourMapData } from '@/lib/tour-map/load'
import { TourMapClient } from '@/components/tour-map/tour-map-client'
import { SITE_URL } from '@/lib/site-config'

export const metadata: Metadata = {
  title: 'Tour Map · Steal Your Stats',
  description: 'Follow the Grateful Dead on the road, year by year, 1965–1995.',
  alternates: { canonical: `${SITE_URL}/tour-map` },
}

export default function TourMapPage() {
  const data = loadTourMapData()

  return (
    <section className="col">
      <div className="crumbs">
        <Link href="/">Home</Link>
        <span className="sep">/</span>
        <span className="cur">Tour Map</span>
      </div>
      <TourMapClient data={data} />
    </section>
  )
}
