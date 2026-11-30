'use client'

import React, { useMemo } from 'react'
import { polylinesToSegments } from '@/lib/tour-map/arcs'

interface LayerProps {
  lines: number[][]
  color: string
  opacity: number
}

function LineLayer({ lines, color, opacity }: LayerProps) {
  const positions = useMemo(() => {
    const flat = polylinesToSegments(lines)
    const out = new Float32Array((flat.length / 2) * 3)
    for (let i = 0, j = 0; i < flat.length; i += 2, j += 3) {
      out[j] = flat[i]
      out[j + 2] = flat[i + 1]
    }
    return out
  }, [lines])

  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color={color} transparent opacity={opacity} />
    </lineSegments>
  )
}

export function Land({ land, borders, states }: { land: number[][]; borders: number[][]; states: number[][] }) {
  return (
    <group>
      <LineLayer lines={land} color="#1a140c" opacity={0.85} />
      <LineLayer lines={borders} color="#1a140c" opacity={0.3} />
      <LineLayer lines={states} color="#1a140c" opacity={0.18} />
    </group>
  )
}
