'use client'

import React, { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { CameraControls } from '@react-three/drei'
import { placeLabels, type MapLabel, type Rect } from '@/lib/tour-map/labels'

const OFFSET_X = 7

/**
 * Lives inside the Canvas but moves plain DOM spans (rendered by the parent) over it.
 * Runs only on rendered frames, so an idle map costs nothing.
 */
export function LabelDriver({ labels, nodes, layer, avoid, maxDistance }: {
  labels: MapLabel[]
  nodes: React.RefObject<Map<string, HTMLSpanElement>>
  layer: React.RefObject<HTMLDivElement | null>
  /** Overlay controls that labels must not slide under. */
  avoid: React.RefObject<HTMLElement | null>[]
  maxDistance: number
}) {
  const controls = useThree(s => s.controls) as unknown as CameraControls | null
  const invalidate = useThree(s => s.invalidate)
  const target = useMemo(() => new THREE.Vector3(), [])
  const v = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => { invalidate() }, [labels, maxDistance, invalidate])

  useFrame(({ camera, size }) => {
    const el = layer.current
    if (!el) return
    if (controls) controls.getTarget(target)
    const show = camera.position.distanceTo(target) < maxDistance
    el.dataset.show = String(show)
    if (!show) return

    const spans = labels.map(l => nodes.current.get(l.key))
    const rects = labels.map((l, i): Rect | null => {
      const span = spans[i]
      if (!span) return null
      v.set(l.x, 0, l.z).project(camera)
      if (v.z > 1) return null
      const x = ((v.x + 1) / 2) * size.width + OFFSET_X
      const h = span.offsetHeight
      const y = ((1 - v.y) / 2) * size.height - h / 2
      const w = span.offsetWidth
      if (x > size.width || x + w < 0 || y > size.height || y + h < 0) return null
      return { x, y, w, h }
    })
    const origin = el.getBoundingClientRect()
    const reserved: Rect[] = avoid.flatMap(ref => {
      const b = ref.current?.getBoundingClientRect()
      return b ? [{ x: b.left - origin.left, y: b.top - origin.top, w: b.width, h: b.height }] : []
    })
    const visible = placeLabels([...reserved, ...rects]).slice(reserved.length)
    spans.forEach((span, i) => {
      if (!span) return
      const r = rects[i]
      if (r) span.style.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px)`
      span.style.visibility = visible[i] ? 'visible' : 'hidden'
    })
  })

  return null
}
