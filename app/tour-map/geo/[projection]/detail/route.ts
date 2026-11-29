import { loadTourMapData } from '@/lib/tour-map/load'
import { buildTourGeoDetail, PROJECTIONS, type ProjectionId } from '@/lib/tour-map/geo'

export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return PROJECTIONS.map(projection => ({ projection }))
}

export async function GET(_req: Request, { params }: { params: Promise<{ projection: string }> }) {
  const { projection } = await params
  return Response.json(buildTourGeoDetail(projection as ProjectionId, loadTourMapData().venues))
}
