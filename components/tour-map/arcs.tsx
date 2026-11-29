'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import type { ArcGeometry } from '@/lib/tour-map/arcs'
import { locate, trailStrength, type Timeline } from '@/lib/tour-map/playback'

const RUST = new THREE.Color('#a8391f')
const PAPER = new THREE.Color('#f1e6cf')
const shade = new THREE.Color()

/**
 * All of a year's hops in one draw call. Playback draws only the first N segments (instanceCount)
 * and fades older hops toward the paper colour; drawn in date order without depth testing,
 * so the newest hop always sits on top.
 */
export function Arcs({ arcs, timeline, playhead }: {
  arcs: ArcGeometry
  timeline: Timeline
  playhead: React.RefObject<number | null>
}) {
  const segments = arcs.points.length / 6
  const { line, colors } = useMemo(() => {
    const geometry = new LineSegmentsGeometry()
    const colors = new Float32Array(Math.max(6, arcs.points.length))
    if (segments > 0) {
      geometry.setPositions(arcs.points)
      geometry.setColors(colors)
    }
    const material = new LineMaterial({ linewidth: 1.6, vertexColors: true, transparent: true, depthTest: false, depthWrite: false })
    const line = new LineSegments2(geometry, material)
    line.renderOrder = 1
    line.frustumCulled = false
    return { line, colors }
  }, [arcs.points, segments])

  useEffect(() => () => {
    line.geometry.dispose()
    line.material.dispose()
  }, [line])

  const painted = useRef<number | 'full' | null>(null)
  useEffect(() => { painted.current = null }, [line])

  const paint = (strengthOf: (stop: number) => number) => {
    for (let stop = 1; stop < arcs.ranges.length; stop++) {
      const [first, count] = arcs.ranges[stop]
      shade.copy(PAPER).lerp(RUST, strengthOf(stop))
      for (let s = first; s < first + count; s++) {
        colors.set([shade.r, shade.g, shade.b, shade.r, shade.g, shade.b], s * 6)
      }
    }
    const attr = line.geometry.getAttribute('instanceColorStart') as THREE.InterleavedBufferAttribute | undefined
    if (attr) attr.data.needsUpdate = true
  }

  useFrame(() => {
    if (segments === 0) return
    const t = playhead.current
    const at = t === null ? null : locate(timeline, t)
    if (!at) {
      if (painted.current !== 'full') {
        paint(() => 1)
        painted.current = 'full'
      }
      line.geometry.instanceCount = segments
      return
    }
    if (painted.current !== at.index) {
      paint(stop => (stop > at.index ? 0 : trailStrength(at.index - stop)))
      painted.current = at.index
    }
    const [first, count] = arcs.ranges[at.index]
    line.geometry.instanceCount = first + Math.ceil(count * at.hop)
  })

  if (segments === 0) return null
  return <primitive object={line} />
}
