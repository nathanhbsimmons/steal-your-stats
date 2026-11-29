'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import type { TourGeo } from '@/lib/tour-map/geo'
import type { TourShow, TourVenue } from '@/lib/tour-map/types'
import { groupRuns } from '@/lib/tour-map/group-runs'
import { toWorld } from '@/lib/tour-map/arcs'
import { CAMERA_FOV, frameFor, meanAngle, type Frame } from '@/lib/tour-map/framing'
import { Land } from './land'
import { VenueDots } from './venue-dots'
import { Arcs } from './arcs'
import { CameraRig, type CameraRigHandle } from './camera-rig'

const EUROPE = new Set(['GB', 'DE', 'FR', 'NL', 'DK', 'SE', 'ES', 'LU'])

type Status = 'loading' | 'error' | 'no-webgl' | 'ready'

function hasWebGL(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

export default function TourMap3D({ venues, yearShows }: { venues: TourVenue[]; yearShows: TourShow[] }) {
  const [geo, setGeo] = useState<TourGeo | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const rig = useRef<CameraRigHandle>(null)
  const box = useRef<HTMLDivElement>(null)
  const [aspect, setAspect] = useState(1.6)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (!hasWebGL()) {
      setStatus('no-webgl')
      return
    }
    const projection = new URLSearchParams(window.location.search).get('projection') === 'equal-earth' ? 'equal-earth' : 'conic'
    let cancelled = false
    fetch(`/tour-map/geo/${projection}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((g: TourGeo) => {
        if (cancelled) return
        setGeo(g)
        setStatus('ready')
      })
      .catch(() => !cancelled && setStatus('error'))
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => el.clientHeight > 0 && setAspect(el.clientWidth / el.clientHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [status])

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of yearShows) m.set(s.venueId, (m.get(s.venueId) ?? 0) + 1)
    return m
  }, [yearShows])
  const stops = useMemo(() => groupRuns(yearShows), [yearShows])

  const frames = useMemo(() => {
    if (!geo) return null
    const region = (pred: (v: TourVenue) => boolean): Frame => {
      const vs = venues.filter(v => pred(v) && geo.venues[v.id])
      // Rotating the frame changes which way is "wide"; frame in the rotated space.
      const azimuth = meanAngle(vs.map(v => geo.north[v.id] ?? 0))
      const cos = Math.cos(-azimuth), sin = Math.sin(-azimuth)
      const pts = vs.map(v => toWorld(geo.venues[v.id], geo.width, geo.height))
      const rotated = pts.map(([x, z]) => [x * cos - z * sin, x * sin + z * cos] as [number, number])
      const f = frameFor(rotated, aspect)!
      const c2 = Math.cos(azimuth), s2 = Math.sin(azimuth)
      return { cx: f.cx * c2 - f.cz * s2, cz: f.cx * s2 + f.cz * c2, distance: f.distance, azimuth }
    }
    return {
      us: region(v => v.countryCode === 'US' && v.lng > -130 && v.lat < 50),
      europe: region(v => EUROPE.has(v.countryCode)),
    }
  }, [geo, venues, aspect])

  const bounds = useMemo(() => {
    const w = geo?.width ?? 1000
    const h = geo?.height ?? 560
    return new THREE.Box3(new THREE.Vector3(-w / 2 - 50, -1, -h / 2 - 50), new THREE.Vector3(w / 2 + 50, 1, h / 2 + 50))
  }, [geo])

  if (status === 'no-webgl') return <p className="tour-map-note">This browser can’t show the 3D map. The table below has every show.</p>
  if (status === 'error') return <p className="tour-map-note">The map didn’t load. The table below has every show.</p>
  if (status === 'loading' || !geo || !frames) return <p className="tour-map-note" aria-live="polite">Loading map…</p>

  return (
    <div ref={box} style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: CAMERA_FOV, near: 0.5, far: 6000 }} aria-hidden="true">
        <color attach="background" args={['#f1e6cf']} />
        <Land land={geo.land} borders={geo.borders} states={geo.states} width={geo.width} height={geo.height} />
        <VenueDots venues={venues} positions={geo.venues} counts={counts} width={geo.width} height={geo.height} precision="venue" color="#a8391f" />
        <VenueDots venues={venues} positions={geo.venues} counts={counts} width={geo.width} height={geo.height} precision="city" color="#2c4a6a" />
        <Arcs stops={stops} positions={geo.venues} width={geo.width} height={geo.height} />
        <CameraRig ref={rig} initial={frames.us} reducedMotion={reducedMotion} bounds={bounds} />
      </Canvas>
      <div style={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 6 }}>
        <button type="button" className="btn" onClick={() => rig.current?.flyTo(frames.us)}>USA</button>
        <button type="button" className="btn" onClick={() => rig.current?.flyTo(frames.europe)}>Europe</button>
      </div>
      <div style={{ position: 'absolute', bottom: 6, left: 8, fontFamily: 'var(--font-mono, monospace)', fontSize: 11, opacity: 0.6 }}>
        projection: {geo.projection}
      </div>
    </div>
  )
}
