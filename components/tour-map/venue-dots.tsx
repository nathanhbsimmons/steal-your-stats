'use client'

import React, { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { CameraControls } from '@react-three/drei'
import type { TourVenue } from '@/lib/tour-map/types'
import { toWorld, type Positions } from '@/lib/tour-map/arcs'

// Dots keep a roughly constant on-screen size: radius scales with camera distance.
const PIXEL_RADIUS_AT_REF = 2.4
const REF_DISTANCE = 600

interface Props {
  venues: TourVenue[]
  positions: Positions
  counts: Map<string, number>
  width: number
  height: number
  precision: 'venue' | 'city'
  color: string
}

const disc = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2)
const ring = new THREE.RingGeometry(0.6, 1, 24).rotateX(-Math.PI / 2)

export function VenueDots({ venues, positions, counts, width, height, precision, color }: Props) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const list = useMemo(() => venues.filter(v => v.precision === precision && positions[v.id]), [venues, positions, precision])
  const lastDistance = useRef(-1)
  const controls = useThree(s => s.controls) as unknown as CameraControls | null
  const invalidate = useThree(s => s.invalidate)
  const target = useMemo(() => new THREE.Vector3(), [])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])

  const layout = (distance: number) => {
    if (!mesh.current) return
    const k = (distance / REF_DISTANCE) * PIXEL_RADIUS_AT_REF
    list.forEach((v, i) => {
      const n = counts.get(v.id) ?? 0
      const r = n === 0 ? 0 : k * (1 + Math.sqrt(n) * 0.25)
      const [x, z] = toWorld(positions[v.id], width, height)
      m.compose(new THREE.Vector3(x, 0.05, z), q, new THREE.Vector3(r, 1, r))
      mesh.current!.setMatrixAt(i, m)
    })
    mesh.current.instanceMatrix.needsUpdate = true
    mesh.current.computeBoundingSphere()
  }

  useLayoutEffect(() => {
    layout(lastDistance.current > 0 ? lastDistance.current : REF_DISTANCE)
    invalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, counts])

  useFrame(({ camera }) => {
    if (controls) controls.getTarget(target)
    const d = camera.position.distanceTo(target)
    if (Math.abs(d - lastDistance.current) / d > 0.01) {
      lastDistance.current = d
      layout(d)
    }
  })

  return (
    <instancedMesh ref={mesh} args={[precision === 'venue' ? disc : ring, undefined, list.length]} key={list.length} renderOrder={2}>
      {/* Drawn after the arcs and without depth testing, so pins stay on top of the lines. */}
      <meshBasicMaterial color={color} transparent depthTest={false} depthWrite={false} />
    </instancedMesh>
  )
}
