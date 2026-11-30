'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { CameraControls } from '@react-three/drei'
import { arcPoint, type ArcGeometry } from '@/lib/tour-map/arcs'
import { locate, type Timeline } from '@/lib/tour-map/playback'
import type { TourStop } from '@/lib/tour-map/types'

const REF_DISTANCE = 600
const TIP_RADIUS = 3.2
const RING_RADIUS = 4

const tipGeometry = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2)
const ringGeometry = new THREE.RingGeometry(0.78, 1, 32).rotateX(-Math.PI / 2)

/**
 * Tip dot rides the hop being drawn; on arrival a ring pulses once per night of the run
 * (a single night gets one gentle pulse). Hidden when the whole year is shown.
 */
export function Playhead({ stops, arcs, timeline, playhead, reducedMotion }: {
  stops: TourStop[]
  arcs: ArcGeometry
  timeline: Timeline
  playhead: React.RefObject<number | null>
  reducedMotion: boolean
}) {
  const tip = useRef<THREE.Mesh>(null)
  const ring = useRef<THREE.Mesh>(null)
  const controls = useThree(s => s.controls) as unknown as CameraControls | null
  const target = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ camera }) => {
    const t = playhead.current
    const at = t === null ? null : locate(timeline, t)
    const tipMesh = tip.current
    const ringMesh = ring.current
    if (!tipMesh || !ringMesh) return
    const here = at ? arcs.anchors[at.index] : null
    if (!at || !here) {
      tipMesh.visible = false
      ringMesh.visible = false
      return
    }
    if (controls) controls.getTarget(target)
    const k = camera.position.distanceTo(target) / REF_DISTANCE

    const from = at.index > 0 ? arcs.anchors[at.index - 1] : null
    const p = from && at.hop < 1 ? arcPoint(from, here, at.hop) : [here[0], 0, here[1]]
    tipMesh.visible = true
    tipMesh.position.set(p[0], p[1] + 0.1, p[2])
    tipMesh.scale.setScalar(k * TIP_RADIUS)

    const landed = at.hop >= 1
    ringMesh.visible = landed
    if (!landed) return
    const nights = stops[at.index].dates.length
    const material = ringMesh.material as THREE.MeshBasicMaterial
    ringMesh.position.set(here[0], 0.1, here[1])
    if (reducedMotion) {
      ringMesh.scale.setScalar(k * RING_RADIUS * 1.6)
      material.opacity = 0.9
      return
    }
    const phase = (at.dwell * nights) % 1
    const strength = nights > 1 ? 1 : 0.55
    ringMesh.scale.setScalar(k * RING_RADIUS * (1 + phase * 2.2))
    material.opacity = strength * (1 - phase)
  })

  return (
    <>
      <mesh ref={tip} geometry={tipGeometry} renderOrder={3} visible={false}>
        <meshBasicMaterial color="#1a140c" transparent depthTest={false} depthWrite={false} />
      </mesh>
      <mesh ref={ring} geometry={ringGeometry} renderOrder={3} visible={false}>
        <meshBasicMaterial color="#a8391f" transparent depthTest={false} depthWrite={false} />
      </mesh>
    </>
  )
}

/** Keeps the demand-driven canvas rendering every frame while playback runs. */
export function Ticker({ active, nudge }: { active: boolean; nudge: unknown }) {
  const invalidate = useThree(s => s.invalidate)
  useFrame(() => { if (active) invalidate() })
  React.useEffect(() => { invalidate() }, [active, nudge, invalidate])
  return null
}

const HOVER_RADIUS = 6.5

/** Highlight ring around the pin under the pointer, so it reads as something to click. */
export function HoverMarker({ point }: { point: [number, number] | null }) {
  const ring = useRef<THREE.Mesh>(null)
  const controls = useThree(s => s.controls) as unknown as CameraControls | null
  const invalidate = useThree(s => s.invalidate)
  const target = useMemo(() => new THREE.Vector3(), [])
  React.useEffect(() => { invalidate() }, [point, invalidate])

  useFrame(({ camera }) => {
    const mesh = ring.current
    if (!mesh) return
    mesh.visible = !!point
    if (!point) return
    if (controls) controls.getTarget(target)
    mesh.position.set(point[0], 0.12, point[1])
    mesh.scale.setScalar((camera.position.distanceTo(target) / REF_DISTANCE) * HOVER_RADIUS)
  })

  return (
    <mesh ref={ring} geometry={ringGeometry} renderOrder={3} visible={false}>
      <meshBasicMaterial color="#a8391f" transparent opacity={0.9} depthTest={false} depthWrite={false} />
    </mesh>
  )
}
