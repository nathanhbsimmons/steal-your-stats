'use client'

import React, { useMemo } from 'react'
import { polylinesToSegments } from '@/lib/tour-map/arcs'

interface LayerProps {
  lines: number[][]
  width: number
  height: number
  color: string
  opacity: number
}

function LineLayer({ lines, width, height, color, opacity }: LayerProps) {
  const positions = useMemo(() => {
    const flat = polylinesToSegments(lines)
    const out = new Float32Array((flat.length / 2) * 3)
    for (let i = 0, j = 0; i < flat.length; i += 2, j += 3) {
      out[j] = flat[i] - width / 2
      out[j + 1] = 0
      out[j + 2] = flat[i + 1] - height / 2
    }
    return out
  }, [lines, width, height])

  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color={color} transparent opacity={opacity} />
    </lineSegments>
  )
}

export function Land({ land, borders, states, width, height }: { land: number[][]; borders: number[][]; states: number[][]; width: number; height: number }) {
  return (
    <group>
      <LineLayer lines={land} width={width} height={height} color="#1a140c" opacity={0.85} />
      <LineLayer lines={borders} width={width} height={height} color="#1a140c" opacity={0.3} />
      <LineLayer lines={states} width={width} height={height} color="#1a140c" opacity={0.18} />
    </group>
  )
}
