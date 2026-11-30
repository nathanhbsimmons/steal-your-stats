'use client'

import React, { useEffect, useImperativeHandle, useRef } from 'react'
import { CameraControls, CameraControlsImpl } from '@react-three/drei'
import * as THREE from 'three'
import { cameraPose, meanAngle, type Frame } from '@/lib/tour-map/framing'

export interface CameraRigHandle {
  flyTo: (frame: Frame) => Promise<void>
  /** Jumps to the frame, but only until the user has moved the map or a flight has run. */
  reframe: (frame: Frame) => void
}

const { ACTION } = CameraControlsImpl
const SETTLE_SMOOTH = 0.25
const FLIGHT_SMOOTH = 0.7
const HANDOFF = 0.8
const HANDOFF_MAX_MS = 1100
// flyTo resolves once the camera is this close to its goal; the last few percent settle on their own.
const LANDED = 0.05
const LAND_MAX_MS = 1800
const scratch = new THREE.Vector3()

function until(c: CameraControlsImpl, done: () => boolean, maxMs: number) {
  return new Promise<void>(resolve => {
    const finish = () => {
      clearTimeout(timer)
      c.removeEventListener('update', check)
      resolve()
    }
    const check = () => { if (done()) finish() }
    if (done()) return resolve()
    const timer = setTimeout(finish, maxMs)
    c.addEventListener('update', check)
  })
}

export function CameraRig({ reducedMotion, bounds, onReady, ref }: {
  reducedMotion: boolean
  bounds: THREE.Box3
  onReady: () => void
  ref?: React.Ref<CameraRigHandle>
}) {
  const controls = useRef<CameraControlsImpl>(null)
  const touched = useRef(false)
  const flight = useRef(0)

  useEffect(() => {
    const c = controls.current
    if (!c) return
    c.mouseButtons.left = ACTION.SCREEN_PAN
    c.mouseButtons.right = ACTION.ROTATE
    c.mouseButtons.wheel = ACTION.DOLLY
    c.touches.one = ACTION.TOUCH_SCREEN_PAN
    c.touches.two = ACTION.TOUCH_DOLLY_ROTATE
    c.dollyToCursor = true
    c.minDistance = 8
    c.maxDistance = 1600
    c.minPolarAngle = 0.05
    c.maxPolarAngle = 1.25
    c.smoothTime = SETTLE_SMOOTH
    c.setBoundary(bounds)
    const onStart = () => { touched.current = true }
    c.addEventListener('controlstart', onStart)
    onReady()
    return () => c.removeEventListener('controlstart', onStart)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useImperativeHandle(ref, () => ({
    reframe(frame) {
      if (!touched.current) void controls.current?.setLookAt(...cameraPose(frame), false)
    },
    async flyTo(frame) {
      const c = controls.current
      if (!c) return
      touched.current = true
      // A newer flight takes over; this one stops issuing camera moves.
      const id = ++flight.current
      if (reducedMotion) {
        await c.setLookAt(...cameraPose(frame), false)
        return
      }
      const from = c.getTarget(new THREE.Vector3())
      const travel = Math.hypot(frame.cx - from.x, frame.cz - from.z)
      c.smoothTime = FLIGHT_SMOOTH
      // Long hops pull back over the midpoint first, so the viewer sees where they're going.
      if (travel > frame.distance * 0.8) {
        // camera-controls measures azimuth the opposite way round from cameraPose.
        const azimuth = meanAngle([-c.azimuthAngle, frame.azimuth ?? 0])
        const mid = { cx: (from.x + frame.cx) / 2, cz: (from.z + frame.cz) / 2, distance: Math.max(frame.distance, travel * 1.15), azimuth }
        const startDistance = c.distance
        void c.setLookAt(...cameraPose(mid), true)
        // smoothDamp approaches its goal asymptotically, so waiting for rest leaves the camera hanging
        // over the midpoint. Hand off to the landing leg once most of the climb is done.
        await until(c, () => {
          const t = c.getTarget(scratch)
          const moved = Math.hypot(t.x - from.x, t.z - from.z) / Math.hypot(mid.cx - from.x, mid.cz - from.z)
          const climbed = (c.distance - startDistance) / (mid.distance - startDistance || 1)
          return moved > HANDOFF && climbed > HANDOFF
        }, HANDOFF_MAX_MS)
        if (id !== flight.current) return
      }
      void c.setLookAt(...cameraPose(frame), true)
      await until(c, () => {
        const t = c.getTarget(scratch)
        return Math.hypot(t.x - frame.cx, t.z - frame.cz) < frame.distance * LANDED && Math.abs(c.distance - frame.distance) < frame.distance * LANDED
      }, LAND_MAX_MS)
      if (id === flight.current) c.smoothTime = SETTLE_SMOOTH
    },
  }), [reducedMotion])

  return <CameraControls ref={controls} makeDefault />
}
