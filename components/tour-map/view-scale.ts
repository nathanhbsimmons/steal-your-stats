'use client'

import { useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { CameraControlsImpl } from '@react-three/drei'

/** Camera distance at which pin and ring radii are given; they scale with distance to keep a steady on-screen size. */
export const REF_DISTANCE = 600

/** Returns a function giving the camera's distance to the point it orbits. */
export function useViewDistance(): (camera: THREE.Camera) => number {
  const controls = useThree(s => s.controls) as CameraControlsImpl | null
  const target = useMemo(() => new THREE.Vector3(), [])
  return camera => {
    if (controls) controls.getTarget(target)
    return camera.position.distanceTo(target)
  }
}

/** CSS-pixel position within the canvas of a point already run through `.project(camera)`. */
export function toScreen(ndc: THREE.Vector3, size: { width: number; height: number }): { x: number; y: number } {
  return { x: ((ndc.x + 1) / 2) * size.width, y: ((1 - ndc.y) / 2) * size.height }
}
