'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import type { TourGeo, TourGeoDetail } from '@/lib/tour-map/geo'
import type { TourShow, TourVenue } from '@/lib/tour-map/types'
import { groupRuns } from '@/lib/tour-map/group-runs'
import { buildArcs, toWorld } from '@/lib/tour-map/arcs'
import type { Timeline } from '@/lib/tour-map/playback'
import { buildLabels } from '@/lib/tour-map/labels'
import { CAMERA_FOV, frameFor, meanAngle, type Frame } from '@/lib/tour-map/framing'
import { Land } from './land'
import { VenueDots } from './venue-dots'
import { Arcs } from './arcs'
import { CameraRig, type CameraRigHandle } from './camera-rig'
import { LabelDriver } from './venue-labels'
import { Playhead, Ticker } from './playhead'
import { usePrefersReducedMotion } from './use-reduced-motion'

// Labels appear once the camera is this much closer than the whole-US view.
const LABEL_ZOOM = 0.5

const EUROPE = new Set(['GB', 'DE', 'FR', 'NL', 'DK', 'SE', 'ES', 'LU'])

type Status = 'loading' | 'error' | 'no-webgl' | 'ready'

function hasWebGL(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

export interface PlaybackView {
  timeline: Timeline
  playhead: React.RefObject<number | null>
  playing: boolean
  /** Index of the stop the playhead is at, or null when the whole year is shown. */
  stop: number | null
  caption: React.ReactNode
  onWholeYear: () => void
}

export default function TourMap3D({ venues, yearShows, playback }: { venues: TourVenue[]; yearShows: TourShow[]; playback: PlaybackView }) {
  const [geo, setGeo] = useState<TourGeo | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const rig = useRef<CameraRigHandle>(null)
  const box = useRef<HTMLDivElement>(null)
  const [aspect, setAspect] = useState(1.6)
  const reducedMotion = usePrefersReducedMotion()
  const labelLayer = useRef<HTMLDivElement>(null)
  const labelNodes = useRef(new Map<string, HTMLSpanElement>())
  const overlay = useRef<HTMLDivElement>(null)
  const captionBox = useRef<HTMLDivElement>(null)
  const avoid = useMemo(() => [overlay, captionBox], [])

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
        // Detailed coastlines load after the map is showing; the coarse ones stay if this fails.
        return fetch(`/tour-map/geo/${projection}/detail`)
          .then(r => (r.ok ? r.json() : null))
          .then((d: TourGeoDetail | null) => {
            if (cancelled || !d) return
            setGeo(prev => (prev ? { ...prev, land: d.land, borders: d.borders, states: d.states } : prev))
          })
          .catch(() => {})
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

  const stops = useMemo(() => groupRuns(yearShows), [yearShows])
  // During playback only the stops reached so far get pins and labels.
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    const reached = playback.stop === null ? stops : stops.slice(0, playback.stop + 1)
    for (const s of reached) m.set(s.venueId, (m.get(s.venueId) ?? 0) + s.dates.length)
    return m
  }, [stops, playback.stop])
  const arcs = useMemo(() => (geo ? buildArcs(stops, geo.venues, geo.width, geo.height) : null), [geo, stops])
  const venuesById = useMemo(() => new Map(venues.map(v => [v.id, v])), [venues])
  const labels = useMemo(
    () => (geo ? buildLabels(counts, venuesById, geo.venues, geo.width, geo.height) : []),
    [geo, counts, venuesById],
  )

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
  if (status === 'loading' || !geo || !frames || !arcs) return <p className="tour-map-note" aria-live="polite">Loading map…</p>

  return (
    <div ref={box} style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: CAMERA_FOV, near: 0.5, far: 6000 }} aria-hidden="true">
        <color attach="background" args={['#f1e6cf']} />
        <Land land={geo.land} borders={geo.borders} states={geo.states} width={geo.width} height={geo.height} />
        <VenueDots venues={venues} positions={geo.venues} counts={counts} width={geo.width} height={geo.height} precision="venue" color="#a8391f" />
        <VenueDots venues={venues} positions={geo.venues} counts={counts} width={geo.width} height={geo.height} precision="city" color="#2c4a6a" />
        <Arcs arcs={arcs} timeline={playback.timeline} playhead={playback.playhead} />
        <Playhead stops={stops} arcs={arcs} timeline={playback.timeline} playhead={playback.playhead} reducedMotion={reducedMotion} />
        <Ticker active={playback.playing} nudge={playback.stop} />
        <LabelDriver labels={labels} nodes={labelNodes} layer={labelLayer} avoid={avoid} maxDistance={frames.us.distance * LABEL_ZOOM} />
        <CameraRig ref={rig} initial={frames.us} reducedMotion={reducedMotion} bounds={bounds} />
      </Canvas>
      <div ref={labelLayer} className="tour-labels" data-show="false" aria-hidden="true">
        {labels.map(l => (
          <span
            key={l.key}
            className="tour-label"
            ref={el => {
              if (el) labelNodes.current.set(l.key, el)
              else labelNodes.current.delete(l.key)
            }}
          >
            {l.text}
          </span>
        ))}
      </div>
      <div ref={overlay} style={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 6 }}>
        <button type="button" className="btn" onClick={() => rig.current?.flyTo(frames.us)}>USA</button>
        <button type="button" className="btn" onClick={() => rig.current?.flyTo(frames.europe)}>Europe</button>
      </div>
      {playback.caption && (
        <div className="tour-caption" ref={captionBox}>
          <div aria-hidden="true">{playback.caption}</div>
          <button type="button" className="tour-btn" onClick={playback.onWholeYear}>Show whole year</button>
        </div>
      )}
    </div>
  )
}
