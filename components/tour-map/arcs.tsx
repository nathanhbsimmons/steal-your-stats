'use client'

import React, { useMemo } from 'react'
import { Line } from '@react-three/drei'
import { buildArcSegments, type Positions } from '@/lib/tour-map/arcs'
import type { TourStop } from '@/lib/tour-map/types'

export function Arcs({ stops, positions, width, height }: { stops: TourStop[]; positions: Positions; width: number; height: number }) {
  const points = useMemo(() => buildArcSegments(stops, positions, width, height), [stops, positions, width, height])
  if (points.length < 6) return null
  return <Line points={points} segments lineWidth={1.6} color="#a8391f" transparent opacity={0.85} />
}
