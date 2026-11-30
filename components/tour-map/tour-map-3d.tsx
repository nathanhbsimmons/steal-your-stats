'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import type { TourGeo, TourGeoDetail } from '@/lib/tour-map/geo'
import type { TourShow, TourVenue } from '@/lib/tour-map/types'
import { groupRuns } from '@/lib/tour-map/group-runs'
import { buildArcs, toWorld } from '@/lib/tour-map/arcs'
import { buildLegs, coreIndices, planShots, regionOf, viewOptions, type Region, type ViewKey } from '@/lib/tour-map/legs'
import type { Timeline } from '@/lib/tour-map/playback'
import { buildLabels, pickNearest, type MapLabel } from '@/lib/tour-map/labels'
import { CAMERA_FOV, frameNorthUp, type Frame } from '@/lib/tour-map/framing'
import { Land } from './land'
import { VenueDots } from './venue-dots'
import { Arcs } from './arcs'
import { CameraRig, type CameraRigHandle } from './camera-rig'
import { AnchorDriver, LabelDriver, ProbeDriver, type ScreenProbe } from './venue-labels'
import { VenuePopover } from './venue-popover'
import { HoverMarker, Playhead, Ticker } from './playhead'
import { usePrefersReducedMotion } from './use-reduced-motion'

// Labels appear once the camera is this much closer than the whole-US view.
const LABEL_ZOOM = 0.5

// Pick radius around a pin, in CSS pixels: fingers need more room than a mouse.
const PICK_MOUSE = 10
const PICK_TOUCH = 22
// A press that moves further than this is a drag of the map, not a tap.
const TAP_SLOP = 6

// Closest the automatic framing gets: a lone stop still shows its surroundings.
const MIN_HOME_DISTANCE = 30
const MIN_AWAY_DISTANCE = 90
// A main area narrower than this (map units, ~1000 km) is named after its busiest city instead of "North America".
const LOCAL_AREA = 60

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
  /** Held above zero while a camera flight runs, so the playback clock waits for it. */
  hold: React.RefObject<number>
}

export default function TourMap3D({ venues, yearShows, playback, controls }: {
  venues: TourVenue[]
  yearShows: TourShow[]
  playback: PlaybackView
  /** Year control (top-left corner) and playback buttons (top-right), drawn over the map. */
  controls: { left: React.ReactNode; right: React.ReactNode }
}) {
  const [geo, setGeo] = useState<TourGeo | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const rig = useRef<CameraRigHandle>(null)
  const [rigReady, setRigReady] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const [aspect, setAspect] = useState(1.6)
  const reducedMotion = usePrefersReducedMotion()
  const labelLayer = useRef<HTMLDivElement>(null)
  const labelNodes = useRef(new Map<string, HTMLSpanElement>())
  const leftCol = useRef<HTMLDivElement>(null)
  const rightCol = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const avoid = useMemo(() => [leftCol, rightCol, popRef, tipRef], [])
  const probe = useRef<ScreenProbe | null>(null)
  const press = useRef<{ x: number; y: number } | null>(null)
  const [selected, setSelected] = useState<string[] | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)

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

  const closePopover = useCallback(() => setSelected(null), [])
  const labelsByKey = useMemo(() => new Map(labels.map(l => [l.key, l])), [labels])
  const pick = (clientX: number, clientY: number, radius: number): MapLabel[] => {
    const rect = box.current?.getBoundingClientRect()
    const p = probe.current
    if (!rect || !p) return []
    const points = labels.map(l => p.project(l.x, l.z))
    return pickNearest(points, clientX - rect.left, clientY - rect.top, radius).map(i => labels[i])
  }
  // The camera controls capture the pointer on the canvas wrapper, so release events target the wrapper,
  // not the canvas. Anything that isn't one of the overlay panels counts as the map.
  const onCanvas = (e: React.PointerEvent) =>
    e.target instanceof Element && !e.target.closest('.tour-overlay, .tour-pop, .tour-tip')

  const onPointerDown = (e: React.PointerEvent) => {
    press.current = onCanvas(e) ? { x: e.clientX, y: e.clientY } : null
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const start = press.current
    press.current = null
    if (!start || !onCanvas(e) || Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP) return
    const hits = pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? PICK_MOUSE : PICK_TOUCH)
    setSelected(hits.length ? hits.map(h => h.key) : null)
    setHovered(null)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.buttons) return
    const key = onCanvas(e) ? (pick(e.clientX, e.clientY, PICK_MOUSE)[0]?.key ?? null) : null
    setHovered(prev => (prev === key ? prev : key))
  }

  const selectedLabels = useMemo(
    () => (selected ?? []).map(k => labelsByKey.get(k)).filter((l): l is MapLabel => !!l),
    [selected, labelsByKey],
  )
  const hoveredLabel = hovered && !selected?.includes(hovered) ? labelsByKey.get(hovered) : undefined
  const anchored = useMemo(() => [
    { el: popRef, point: selectedLabels[0] ? ([selectedLabels[0].x, selectedLabels[0].z] as [number, number]) : null },
    { el: tipRef, point: hoveredLabel ? ([hoveredLabel.x, hoveredLabel.z] as [number, number]) : null },
  ], [selectedLabels, hoveredLabel])

  // Whole-of-North-America view: sets the zoom level where labels appear.
  const overview = useMemo(() => {
    if (!geo) return null
    const home = venues.filter(v => regionOf(v) === 'home' && geo.venues[v.id])
    return frameNorthUp(home.map(v => toWorld(geo.venues[v.id], geo.width, geo.height)), home.map(v => geo.north[v.id] ?? 0), aspect)
  }, [geo, venues, aspect])

  const legs = useMemo(() => buildLegs(stops, venuesById), [stops, venuesById])
  const yearView = useMemo(() => {
    if (!geo || !arcs || !overview) return null
    const regionAt: Region[] = []
    legs.forEach(l => { for (let i = l.from; i <= l.to; i++) regionAt[i] = l.region })
    const placed = stops.map((_, i) => i).filter(i => arcs.anchors[i])
    const frameOf = (idx: number[], minDistance: number) =>
      frameNorthUp(idx.map(i => arcs.anchors[i]!), idx.map(i => geo.north[stops[i].venueId] ?? 0), aspect, minDistance)

    const homeIdx = placed.filter(i => regionAt[i] === 'home')
    const core = coreIndices(homeIdx.map(i => arcs.anchors[i]!), homeIdx.map(i => stops[i].dates.length)).map(k => homeIdx[k])
    const home = frameOf(core, MIN_HOME_DISTANCE) ?? overview
    const wide = frameOf(homeIdx, MIN_HOME_DISTANCE) ?? home
    const legFrames = legs.map(l => (l.region === 'home' ? null : frameOf(placed.filter(i => i >= l.from && i <= l.to), MIN_AWAY_DISTANCE)))

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (const i of core) {
      const [x, z] = arcs.anchors[i]!
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
    }
    const inCore = (i: number) => {
      const p = arcs.anchors[i]
      return !!p && p[0] >= minX && p[0] <= maxX && p[1] >= minZ && p[1] <= maxZ
    }
    const all = frameOf(placed, MIN_HOME_DISTANCE) ?? wide
    const frameForView = (key: ViewKey): Frame =>
      key === 'home' ? home : key === 'wide' ? wide : key === 'all' ? all : (legFrames[Number(key.slice(4))] ?? home)

    const nights = new Map<string, number>()
    for (const i of core) {
      const city = venuesById.get(stops[i].venueId)?.city ?? ''
      nights.set(city, (nights.get(city) ?? 0) + stops[i].dates.length)
    }
    const topCity = [...nights].sort((a, b) => b[1] - a[1])[0]?.[0]
    const local = core.length > 0 && Math.max(maxX - minX, maxZ - minZ) < LOCAL_AREA && topCity
    const views = viewOptions(legs, local ? `Around ${topCity}` : 'North America', !!local && core.length < homeIdx.length)
    return { home, shots: planShots(legs, inCore), frameForView, views }
  }, [geo, arcs, overview, legs, stops, aspect, venuesById])
  const [view, setView] = useState<ViewKey>('home')

  const yearKey = yearShows[0]?.date.slice(0, 4) ?? ''
  useEffect(() => { setSelected(null) }, [yearKey])
  // The popover becomes visible on the next drawn frame, once it has been placed; hidden elements can't take focus.
  useEffect(() => {
    if (!selected) return
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => popRef.current?.focus({ preventScroll: true }))
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [selected])
  const lastYear = useRef<string | null>(null)
  // Static view: frame each year's home region. Snaps on load and resize, flies when the year changes.
  useEffect(() => {
    const r = rig.current
    if (!rigReady || !r || !yearView || playback.playing) return
    const changed = lastYear.current !== null && lastYear.current !== yearKey
    lastYear.current = yearKey
    setView('home')
    if (changed) void r.flyTo(yearView.home)
    else r.reframe(yearView.home)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- playback.playing only gates; it must not re-run this
  }, [rigReady, yearView, yearKey])

  // Playback: when the next stop needs a different shot, fly there while the clock holds.
  const shotKey = useRef<string | null>(null)
  const { stop, hold } = playback
  useEffect(() => {
    const r = rig.current
    if (!r || !yearView) return
    if (stop === null) {
      if (shotKey.current !== null) {
        setView('home')
        void r.flyTo(yearView.home)
      }
      shotKey.current = null
      return
    }
    const shot = yearView.shots.find(s => stop >= s.from && stop <= s.to)
    if (!shot) return
    const key = `${yearKey}:${shot.key}`
    if (key === shotKey.current) return
    shotKey.current = key
    // A wide shot only has its own menu entry when the main area is local; otherwise it reads as the main area.
    setView(yearView.views.some(o => o.key === shot.key) ? shot.key : 'home')
    hold.current += 1
    void r.flyTo(yearView.frameForView(shot.key)).finally(() => { hold.current -= 1 })
  }, [stop, yearView, yearKey, hold])

  const bounds = useMemo(() => {
    const w = geo?.width ?? 1000
    const h = geo?.height ?? 560
    return new THREE.Box3(new THREE.Vector3(-w / 2 - 50, -1, -h / 2 - 50), new THREE.Vector3(w / 2 + 50, 1, h / 2 + 50))
  }, [geo])

  // Without a map the year control still has to work, since it drives the show list below.
  const fallback = (note: string, live = false) => (
    <div className="tour-map-fallback">
      {controls.left}
      <p className="tour-map-note" aria-live={live ? 'polite' : undefined}>{note}</p>
    </div>
  )
  if (status === 'no-webgl') return fallback('This browser can’t show the 3D map. The table below has every show.')
  if (status === 'error') return fallback('The map didn’t load. The table below has every show.')
  if (status === 'loading' || !geo || !overview || !yearView || !arcs) return fallback('Loading map…', true)

  return (
    <div
      ref={box}
      style={{ position: 'relative', width: '100%', height: '100%', cursor: hoveredLabel ? 'pointer' : undefined }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setHovered(null)}
    >
      <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: CAMERA_FOV, near: 0.5, far: 6000 }} aria-hidden="true">
        <color attach="background" args={['#f1e6cf']} />
        <Land land={geo.land} borders={geo.borders} states={geo.states} width={geo.width} height={geo.height} />
        <VenueDots venues={venues} positions={geo.venues} counts={counts} width={geo.width} height={geo.height} precision="venue" color="#a8391f" />
        <VenueDots venues={venues} positions={geo.venues} counts={counts} width={geo.width} height={geo.height} precision="city" color="#2c4a6a" />
        <Arcs arcs={arcs} timeline={playback.timeline} playhead={playback.playhead} />
        <Playhead stops={stops} arcs={arcs} timeline={playback.timeline} playhead={playback.playhead} reducedMotion={reducedMotion} />
        <Ticker active={playback.playing} nudge={playback.stop} />
        <LabelDriver labels={labels} nodes={labelNodes} layer={labelLayer} avoid={avoid} maxDistance={overview.distance * LABEL_ZOOM} />
        <HoverMarker point={hoveredLabel ? [hoveredLabel.x, hoveredLabel.z] : null} />
        <ProbeDriver probe={probe} />
        <AnchorDriver items={anchored} />
        <CameraRig ref={rig} reducedMotion={reducedMotion} bounds={bounds} onReady={() => setRigReady(true)} />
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
      <div ref={leftCol} className="tour-overlay left">
        <div className="tour-panel">
          {controls.left}
          {yearView.views.length > 1 && (
            <label className="tour-view" title="Move the camera to part of this year’s touring">
              <span>View</span>
              <select
                value={view}
                onChange={e => {
                  const key = e.target.value as ViewKey
                  setView(key)
                  void rig.current?.flyTo(yearView.frameForView(key))
                }}
              >
                {yearView.views.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
            </label>
          )}
        </div>
        {playback.caption && (
          <div className="tour-caption">
            <div aria-hidden="true">{playback.caption}</div>
            <button type="button" className="tour-btn" onClick={playback.onWholeYear} title="Stop playback and show every stop of the year again">
              End playback
            </button>
          </div>
        )}
      </div>
      <div ref={rightCol} className="tour-overlay right">
        {controls.right}
      </div>
      {hoveredLabel && (
        <div ref={tipRef} className="tour-tip" aria-hidden="true">
          {hoveredLabel.text} · {hoveredLabel.weight} {hoveredLabel.weight === 1 ? 'show' : 'shows'}
          <span className="hint">Click for the show list</span>
        </div>
      )}
      {selectedLabels.length > 0 && (
        <VenuePopover
          ref={popRef}
          venueIds={[...new Set(selectedLabels.flatMap(l => l.venueIds))]}
          venuesById={venuesById}
          yearShows={yearShows}
          onClose={closePopover}
        />
      )}
    </div>
  )
}
