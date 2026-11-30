'use client'

import React, { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { placeLabels, type MapLabel, type Rect } from '@/lib/tour-map/labels'
import { toScreen, useViewDistance } from './view-scale'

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
  const viewDistance = useViewDistance()
  const invalidate = useThree(s => s.invalidate)
  const v = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => { invalidate() }, [labels, maxDistance, invalidate])

  useFrame(({ camera, size }) => {
    const el = layer.current
    if (!el) return
    const show = viewDistance(camera) < maxDistance
    el.dataset.show = String(show)
    if (!show) return

    const spans = labels.map(l => nodes.current.get(l.key))
    const rects = labels.map((l, i): Rect | null => {
      const span = spans[i]
      if (!span) return null
      v.set(l.x, 0, l.z).project(camera)
      if (v.z > 1) return null
      const s = toScreen(v, size)
      const x = s.x + OFFSET_X
      const h = span.offsetHeight
      const y = s.y - h / 2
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

export interface ScreenProbe {
  /** Screen position (CSS px, relative to the canvas) of a map point, or null if it is behind the camera. */
  project: (x: number, z: number) => { x: number; y: number } | null
}

/** Exposes the live camera to DOM event handlers outside the Canvas. */
export function ProbeDriver({ probe }: { probe: React.RefObject<ScreenProbe | null> }) {
  const camera = useThree(s => s.camera)
  const size = useThree(s => s.size)
  const v = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => {
    probe.current = {
      project(x, z) {
        v.set(x, 0, z).project(camera)
        if (v.z > 1) return null
        return toScreen(v, size)
      },
    }
  }, [camera, size, v, probe])
  return null
}

export interface Anchored {
  el: React.RefObject<HTMLElement | null>
  point: [number, number] | null
}

const GAP_ABOVE = 12
const EDGE = 8

/** Keeps DOM overlays (popover, tooltip) above their map point as the camera moves; flips below near the top edge. */
export function AnchorDriver({ items }: { items: Anchored[] }) {
  const invalidate = useThree(s => s.invalidate)
  const v = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => { invalidate() }, [items, invalidate])

  useFrame(({ camera, size }) => {
    for (const { el, point } of items) {
      const node = el.current
      if (!node) continue
      if (!point) {
        node.style.visibility = 'hidden'
        continue
      }
      v.set(point[0], 0, point[1]).project(camera)
      const { x: sx, y: sy } = toScreen(v, size)
      const w = node.offsetWidth
      const h = node.offsetHeight
      const off = v.z > 1 || sx < 0 || sx > size.width || sy < 0 || sy > size.height
      const x = Math.min(size.width - w - EDGE, Math.max(EDGE, sx - w / 2))
      const above = sy - GAP_ABOVE - h
      const y = above >= EDGE ? above : Math.min(size.height - h - EDGE, sy + GAP_ABOVE)
      node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      node.style.visibility = off ? 'hidden' : 'visible'
    }
  })
  return null
}
