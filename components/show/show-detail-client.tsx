'use client'

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { usePlayer } from '@/lib/contexts/player-context'
import { TimelineStrip } from '@/components/ui/timeline-strip'
import { formatArchiveTrackName } from '@/lib/hooks/use-audio-player'
import { formatDuration, slugifyVenue } from '@/lib/utils'
import { getEraForYear } from '@/lib/eras'
import { toRoman } from '@/lib/roman'
import { matchArchiveTracksToSetlist, formatBonusTrackTitle, deriveBonusSectionLabel } from '@/lib/archive-track-match'
import { hasMissingAudio, missingAudioMessage } from '@/lib/missing-audio'
import { recordingLabel } from '@/lib/recording-label'
import type { ArchiveTrackPayload, ArchiveSetlistMatch, ShowDetail } from '@/lib/show-of-the-day-types'
import type { OfficialRelease } from '@/lib/official-releases'
import type { ShowRef } from '@/lib/services/realtime-song-facts'
import { ReleaseBadge, ReleaseLegend } from '@/components/ui/release-badge'
import { ChevronDownIcon, ChevronUpIcon, PauseIcon, PlayIcon } from '@/components/ui/media-icons'

function formatDateLong(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })
}

export function ShowDetailClient({ date, initialShow, officialReleases = [], adjacentShows = { prev: null, next: null } }: { date: string; initialShow: ShowDetail; officialReleases?: OfficialRelease[]; adjacentShows?: { prev: ShowRef | null; next: ShowRef | null } }) {
  const show = initialShow

  const { enqueueEntireShow, enqueueShowTrack, playShowTrack, pause, currentTrack, isPlaying, prependToQueue, selectTrack, addToQueue } = usePlayer()

  const [queuedSet, setQueuedSet] = useState<Set<number>>(new Set())
  const [flashIdx, setFlashIdx] = useState<number | null>(null)
  const [isEnqueuing, setIsEnqueuing] = useState(false)

  interface ArchiveRecording {
    identifier: string
    archiveTitle?: string
    description?: string | null
    tracks: ArchiveTrackPayload[]
  }
  interface RecordingCandidate { identifier: string; title: string; recordingType: string; score: number }
  const [archiveRecording, setArchiveRecording] = useState<ArchiveRecording | null>(null)
  const [archiveLoaded, setArchiveLoaded] = useState(false)
  const [candidates, setCandidates] = useState<RecordingCandidate[]>([])
  const [switchingRecording, setSwitchingRecording] = useState(false)
  const [showRecording, setShowRecording] = useState(false)

  // Matches archive tracks against the setlist. null = archive not yet loaded
  // (show pending shimmer). Tracks that don't match any song (banter, tuning,
  // a bundled soundcheck, etc.) end up in `bonus` instead of the setlist.
  const archiveMatch = useMemo((): ArchiveSetlistMatch | null => {
    if (!archiveLoaded) return null
    const setlistSongs = show.sets.flatMap(s => s.songs)
    if (!archiveRecording) return { matched: setlistSongs.map((song, flatIdx) => ({ song, flatIdx, track: null })), bonus: [] }
    return matchArchiveTracksToSetlist(archiveRecording.tracks, setlistSongs)
  }, [archiveLoaded, archiveRecording, show])

  const archiveCoveredIndices = useMemo((): Set<number> | null => {
    if (!archiveMatch) return null
    return new Set(archiveMatch.matched.filter(m => m.track).map(m => m.flatIdx))
  }, [archiveMatch])

  const archiveSegueIndices = useMemo((): Set<number> => {
    if (!archiveMatch) return new Set()
    return new Set(archiveMatch.matched.filter(m => m.track?.title?.trim().endsWith('>')).map(m => m.flatIdx))
  }, [archiveMatch])

  const archiveDurations = useMemo((): Map<number, number> => {
    if (!archiveMatch) return new Map()
    return new Map(archiveMatch.matched.filter(m => m.track?.duration).map(m => [m.flatIdx, m.track!.duration!]))
  }, [archiveMatch])

  // Background fetch: resolve archive.org item + load tracks for display and comparison.
  // Runs after mount; does not block the UI. Skipped below the 767px breakpoint
  // where this route is CSS-hidden behind MobileShell, which does its own
  // equivalent fetch — avoids firing the same archive.org round trip twice.
  useEffect(() => {
    if (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767px)').matches) {
      setArchiveLoaded(true)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const resolveRes = await fetch('/api/archive/resolve-show', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date, venue: show.venue, city: show.city, totalSongs: show.totalSongs }),
        })
        if (!resolveRes.ok || cancelled) return
        const archiveData = await resolveRes.json()

        const tracksRes = await fetch('/api/archive/song-tracks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId: archiveData.identifier, songTitle: '' }),
        })
        if (cancelled) return
        const { tracks } = tracksRes.ok ? await tracksRes.json() : { tracks: [] }

        const recording: ArchiveRecording = {
          identifier: archiveData.identifier,
          archiveTitle: archiveData.title,
          description: archiveData.description ?? null,
          tracks: (tracks as ArchiveTrackPayload[]).filter(t => t.url),
        }
        setArchiveRecording(recording)
        if (Array.isArray(archiveData.candidates)) {
          setCandidates(archiveData.candidates)
        }
        // Auto-expand when the recording has significantly fewer tracks than the setlist
        if (recording.tracks.length > 0 && Math.abs(recording.tracks.length - show.totalSongs) > 2) {
          setShowRecording(true)
        }
      } catch {} finally {
        if (!cancelled) setArchiveLoaded(true)
      }
    })()
    return () => { cancelled = true }
  }, [show, date])

  const handlePlayShow = async (startFrom?: number) => {
    setIsEnqueuing(true)
    try {
      const songs = show.sets.flatMap(s => s.songs)
      await enqueueEntireShow(
        { date, venue: show.venue, city: show.city, identifier: archiveRecording?.identifier },
        { clearExisting: true, songs, startFrom },
      )
    } catch {
      // Archive.org may not have a recording for every show
    } finally {
      setIsEnqueuing(false)
    }
  }

  const handlePlaySingleSong = useCallback(async (flatIdx: number) => {
    const songs = show.sets.flatMap(s => s.songs)
    try {
      await playShowTrack(
        { date, venue: show.venue, city: show.city, identifier: archiveRecording?.identifier },
        flatIdx,
        songs,
      )
    } catch {}
  }, [show, date, archiveRecording, playShowTrack])

  const handlePlayArchiveTrack = useCallback(async (archiveIdx: number) => {
    try {
      await enqueueEntireShow(
        { date, venue: show.venue, city: show.city, identifier: archiveRecording?.identifier },
        { clearExisting: true, startFromArchiveIdx: archiveIdx },
      )
    } catch {}
  }, [show, date, archiveRecording, enqueueEntireShow])

  const handlePlayBonusTrack = useCallback((archiveTrack: ArchiveTrackPayload) => {
    const track = {
      id: archiveTrack.id,
      name: formatBonusTrackTitle(archiveTrack),
      url: archiveTrack.url,
      duration: archiveTrack.duration,
      showDate: date,
      venue: show.venue,
      city: show.city,
      archiveItemId: archiveTrack.archiveItemId,
    }
    prependToQueue([track])
    selectTrack(track)
  }, [show, date, prependToQueue, selectTrack])

  const handleAddBonusTrack = useCallback((e: React.MouseEvent, archiveTrack: ArchiveTrackPayload) => {
    e.stopPropagation()
    addToQueue([{
      id: archiveTrack.id,
      name: formatBonusTrackTitle(archiveTrack),
      url: archiveTrack.url,
      duration: archiveTrack.duration,
      showDate: date,
      venue: show.venue,
      city: show.city,
      archiveItemId: archiveTrack.archiveItemId,
    }])
  }, [show, date, addToQueue])

  const handleSwitchRecording = useCallback(async (identifier: string) => {
    if (identifier === archiveRecording?.identifier || switchingRecording) return
    setSwitchingRecording(true)
    try {
      const tracksRes = await fetch('/api/archive/song-tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: identifier, songTitle: '' }),
      })
      const { tracks } = tracksRes.ok ? await tracksRes.json() : { tracks: [] }
      const cand = candidates.find(c => c.identifier === identifier)
      setArchiveRecording({
        identifier,
        archiveTitle: cand?.title,
        tracks: (tracks as ArchiveTrackPayload[]).filter(t => t.url),
      })
      setShowRecording(true)
    } catch {
      // leave archiveRecording unchanged
    } finally {
      setSwitchingRecording(false)
    }
  }, [archiveRecording?.identifier, candidates, switchingRecording])

  const handleAddToQueue = useCallback(async (e: React.MouseEvent, flatIdx: number) => {
    e.stopPropagation()
    setFlashIdx(flatIdx)
    setQueuedSet(prev => new Set([...prev, flatIdx]))
    setTimeout(() => setFlashIdx(null), 700)
    try {
      const songs = show.sets.flatMap(s => s.songs)
      await enqueueShowTrack(
        { date, venue: show.venue, city: show.city, identifier: archiveRecording?.identifier },
        flatIdx,
        songs,
      )
    } catch {}
  }, [show, date, archiveRecording, enqueueShowTrack])

  const autoplayedRef = useRef(false)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const autoplay = new URLSearchParams(window.location.search).get('autoplay') === '1'
    if (autoplay && !autoplayedRef.current) {
      autoplayedRef.current = true
      void handlePlayShow()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const location = `${show.city}${show.state ? `, ${show.state}` : ''}, ${show.country}`

  let setIndex = 0

  return (
    <section className="col">
      {/* Breadcrumbs */}
      <div className="crumbs">
        <Link href="/">Home</Link>
        <span className="sep">/</span>
        <Link href="/shows">Shows</Link>
        <span className="sep">/</span>
        <Link href={`/shows/${date.slice(0, 4)}`}>{date.slice(0, 4)}</Link>
        <span className="sep">/</span>
        <span className="cur">{date}</span>
        {show.setlistUrl && (
          <>
            <span className="sep" style={{ marginLeft: 'auto' }} />
            <a href={show.setlistUrl} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 'auto' }}>
              setlist.fm ↗
            </a>
          </>
        )}
      </div>

      {/* Page head */}
      <div className="page-head">
        <div>
          <div className="kicker">
            Show · Grateful Dead
            {(() => {
              const era = getEraForYear(parseInt(date.slice(0, 4), 10))
              return era ? (
                <>
                  {' · '}
                  <Link href={`/eras/${era.id}`} style={{ color: 'inherit', textDecoration: 'underline' }}>{era.name}</Link>
                </>
              ) : null
            })()}
          </div>
          <h2 style={{ fontSize: 40, lineHeight: 1.05 }}>
            {formatDateLong(show.date)}
          </h2>
          <div className="lede" style={{ marginTop: 4 }}>
            <Link href={`/venues/${slugifyVenue(show.venue, show.city)}`} style={{ fontStyle: 'normal', color: 'var(--ink)', fontWeight: 'bold', textDecoration: 'underline' }}>
              {show.venue}
            </Link>
            {' · '}{location}
          </div>
          {(() => {
            const musicSets = show.sets.filter(s => !s.encore && s.songs.length > 0)
            const encoreSet = show.sets.find(s => s.encore && s.songs.length > 0)
            const opener = musicSets[0]?.songs[0]
            const closer = musicSets[musicSets.length - 1]?.songs.slice(-1)[0]
            if (!opener || !closer) return null
            return (
              <p className="lede" style={{ marginTop: 8, maxWidth: 640 }}>
                The Grateful Dead played {show.totalSongs} songs across {musicSets.length} set{musicSets.length !== 1 ? 's' : ''} at{' '}
                {show.venue} on {formatDateLong(show.date)}, opening with {opener} and closing with {closer}
                {encoreSet?.songs[0] ? `, encoring with ${encoreSet.songs[0]}` : ''}.
              </p>
            )
          })()}
          {officialReleases.length > 0 && (
            <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {officialReleases.map((r, i) => (
                <ReleaseBadge key={`${r.series}-${i}`} releases={[r]} />
              ))}
            </div>
          )}
          {officialReleases.length > 0 && <ReleaseLegend inline releases={officialReleases} />}
        </div>
        <div className="toolbar">
          <span>{show.totalSongs} songs</span>
          {!archiveLoaded ? (
            <button className="btn primary" disabled style={{ opacity: 0.7 }}>
              <span className="play-tri">…</span> Loading…
            </button>
          ) : archiveRecording && archiveRecording.tracks.length > 0 ? (
            <button className="btn primary" onClick={() => handlePlayShow()} disabled={isEnqueuing} style={isEnqueuing ? { opacity: 0.7 } : undefined}>
              <span className="play-tri">{isEnqueuing ? '…' : <PlayIcon />}</span> {isEnqueuing ? 'Loading…' : 'Play entire show'}
            </button>
          ) : null}
        </div>
      </div>

      {/* Prev/next adjacent show nav */}
      <div className="show-pager">
        {adjacentShows.prev ? (
          <Link href={`/show/${adjacentShows.prev.date}`} className="pg">
            <span className="arrow">⟵</span>
            <span className="col">
              <span className="lbl">previous show</span>
              <span className="date">{adjacentShows.prev.date}</span>
              <span className="venue">{adjacentShows.prev.venue}</span>
            </span>
          </Link>
        ) : (
          <span className="pg muted">
            <span className="col">
              <span className="lbl">start of run</span>
            </span>
          </span>
        )}
        {adjacentShows.next ? (
          <Link href={`/show/${adjacentShows.next.date}`} className="pg right">
            <span className="col" style={{ alignItems: 'flex-end' }}>
              <span className="lbl">next show</span>
              <span className="date">{adjacentShows.next.date}</span>
              <span className="venue">{adjacentShows.next.venue}</span>
            </span>
            <span className="arrow">⟶</span>
          </Link>
        ) : (
          <span className="pg right muted">
            <span className="col">
              <span className="lbl">end of run</span>
            </span>
          </span>
        )}
      </div>

      {/* Recording mismatch warning — only when setlist songs are actually
          missing from the tape, not when the tape just has extra bonus
          material (handled by the bonus section below). */}
      {hasMissingAudio(archiveCoveredIndices, show.totalSongs) && (
        <div className="margin-note" style={{ marginTop: 8, borderColor: 'var(--rust)' }}>
          <span className="head" style={{ color: 'var(--rust)' }}>Recording note</span>
          {missingAudioMessage({ candidateCount: candidates.length, switcherLocation: 'below' })}
        </div>
      )}

      {/* Timeline strip */}
      {show.sets.length > 0 && (
        <TimelineStrip
          sets={show.sets}
          showDate={date}
          onPlayFrom={handlePlayShow}
        />
      )}

      {/* Setlist */}
      {(() => {
        let flatOffset = 0
        return (
          <div className="setlist">
            {show.sets.map((set, si) => {
              const isEncore = set.encore
              const romanIdx = isEncore ? si : setIndex++
              const roman = isEncore ? 'E.' : `${toRoman(romanIdx + 1)}.`
              const setOffset = flatOffset
              flatOffset += set.songs.length
              return (
                <div key={si} className={`set-block${si % 2 === 1 ? ' alt' : ''}`}>
                  <div className="set-head">
                    <h3>
                      <span className="roman">{roman}</span>
                      {isEncore ? 'Encore' : set.name}
                    </h3>
                    <div className="duration">{set.songs.length} songs</div>
                  </div>
                  {set.songs.map((song, ji) => {
                    const songFlatIdx = setOffset + ji
                    const isCurrentSong = currentTrack?.name?.toLowerCase().includes(song.toLowerCase())
                    const pending = archiveCoveredIndices === null
                    const inArchive = !pending && archiveCoveredIndices!.has(songFlatIdx)
                    const hasSegue = set.segues?.[ji] === true || archiveSegueIndices.has(songFlatIdx)
                    return (
                      <div
                        key={`s${ji}`}
                        className={`track${isCurrentSong && isPlaying ? ' playing' : ''}${pending ? ' pending' : ''}${!inArchive && !pending && archiveRecording !== null ? ' unavailable' : ''}`}
                        onClick={inArchive ? () => { if (isCurrentSong && isPlaying) { pause() } else { void handlePlaySingleSong(songFlatIdx) } } : undefined}
                        onKeyDown={inArchive ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (isCurrentSong && isPlaying) { pause() } else { void handlePlaySingleSong(songFlatIdx) } } } : undefined}
                        role={inArchive ? 'button' : undefined}
                        tabIndex={inArchive ? 0 : undefined}
                        aria-label={inArchive ? `${isCurrentSong && isPlaying ? 'Pause' : 'Play'} ${song}` : undefined}
                        data-queue-safe={inArchive ? 'true' : undefined}
                      >
                        <span className="num">{String(ji + 1).padStart(2, '0')}</span>
                        <span
                          className="play-dot"
                          style={!inArchive && !pending ? { visibility: 'hidden' } : undefined}
                        >
                          {isCurrentSong && isPlaying ? <PauseIcon /> : <PlayIcon />}
                        </span>
                        <Link
                          href={`/song/${encodeURIComponent(song)}`}
                          className="title"
                          onClick={e => e.stopPropagation()}
                          style={{ textDecoration: 'none', display: 'block' }}
                        >
                          {song}{hasSegue && <span style={{ fontFamily: 'var(--mono)', fontSize: 16, color: 'var(--rust)', marginLeft: 8, fontWeight: 500 }}>→</span>}
                        </Link>
                        {!inArchive && !pending && archiveRecording !== null ? (
                          <span className="unavail">Audio Unavailable</span>
                        ) : (
                          <Link
                            href={`/song/${encodeURIComponent(song)}`}
                            className="chev"
                            onClick={e => e.stopPropagation()}
                          >go to song ↗</Link>
                        )}
                        <span className="dur">
                          {archiveDurations.has(songFlatIdx) ? formatDuration(archiveDurations.get(songFlatIdx)!) : ''}
                        </span>
                        {inArchive ? (
                          <button
                            className={`add-q${flashIdx === songFlatIdx ? ' flash' : queuedSet.has(songFlatIdx) ? ' queued' : ''}`}
                            title="Add to queue"
                            onClick={e => handleAddToQueue(e, songFlatIdx)}
                          >+</button>
                        ) : (
                          <span style={{ width: 26, display: 'inline-block' }} />
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )
      })()}

      {/* Bonus tracks (soundcheck, banter, etc.) bundled in the recording but not part of the setlist */}
      {archiveMatch && archiveMatch.bonus.length > 0 && (
        <div className="setlist" style={{ marginTop: 4 }}>
          <div className="set-block">
            <div className="set-head">
              <h3><span className="roman">B.</span>{deriveBonusSectionLabel(archiveMatch.bonus, archiveRecording?.description)}</h3>
              <div className="duration">{archiveMatch.bonus.length} tracks</div>
            </div>
            {archiveMatch.bonus.map(track => {
              const displayName = formatBonusTrackTitle(track)
              const isCurrentBonus = currentTrack?.url === track.url
              return (
                <div
                  key={track.id}
                  className={`track${isCurrentBonus && isPlaying ? ' playing' : ''}`}
                  onClick={() => { if (isCurrentBonus && isPlaying) { pause() } else { handlePlayBonusTrack(track) } }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (isCurrentBonus && isPlaying) { pause() } else { handlePlayBonusTrack(track) } } }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${isCurrentBonus && isPlaying ? 'Pause' : 'Play'} ${displayName}`}
                  data-queue-safe="true"
                >
                  <span className="num" style={{ opacity: 0.35, fontSize: 13 }}>·</span>
                  <span className="play-dot">{isCurrentBonus && isPlaying ? <PauseIcon /> : <PlayIcon />}</span>
                  <span className="title" style={{ fontStyle: 'italic', display: 'block' }}>{displayName}</span>
                  <span className="chev" />
                  <span className="dur">{track.duration ? formatDuration(track.duration) : ''}</span>
                  <button
                    className="add-q"
                    title="Add to queue"
                    onClick={e => handleAddBonusTrack(e, track)}
                  >+</button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Archive.org recording section */}
      {archiveRecording && (() => {
        const currentCandidate = candidates.find(c => c.identifier === archiveRecording.identifier)
        const altCandidates = candidates.filter(c => c.identifier !== archiveRecording.identifier)
        const currentLabel = recordingLabel({ identifier: archiveRecording.identifier, recordingType: currentCandidate?.recordingType })
        return (
          <div style={{ marginTop: 16, border: '2px solid var(--gray)', borderRadius: 12, overflow: 'hidden' }}>
            <button
              onClick={() => setShowRecording(s => !s)}
              style={{
                width: '100%', display: 'flex', justifyContent: 'space-between',
                alignItems: 'center', padding: '10px 14px', background: 'none',
                border: 'none', cursor: 'pointer', textAlign: 'left',
                borderBottom: showRecording ? '2px solid var(--gray)' : 'none',
              }}
            >
              <div>
                <div style={{ fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: '0.08em', color: 'var(--ink-3)', textTransform: 'uppercase' }}>
                  Archive.org Recording
                </div>
                <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink)', marginTop: 2 }} title={archiveRecording.identifier}>
                  {currentLabel.primary}
                </div>
              </div>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-3)', display: 'flex', gap: 10, alignItems: 'center', flexShrink: 0, marginLeft: 12 }}>
                {altCandidates.length > 0 && (
                  <span style={{ fontSize: 10, color: 'var(--ink-3)' }}>
                    +{altCandidates.length} more
                  </span>
                )}
                <span>{archiveRecording.tracks.length} tracks</span>
                <span>{showRecording ? <ChevronUpIcon /> : <ChevronDownIcon />}</span>
              </div>
            </button>

            {showRecording && (
              <div>
                {/* Recording picker — shown when multiple recordings exist for this date */}
                {altCandidates.length > 0 && (
                  <div style={{ padding: '8px 14px 10px', borderBottom: '1px solid var(--gray)', background: 'var(--paper)' }}>
                    <div style={{ fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: '0.08em', color: 'var(--ink-3)', textTransform: 'uppercase', marginBottom: 6 }}>
                      Switch recording
                    </div>
                    {altCandidates.map(c => {
                      const label = recordingLabel(c)
                      return (
                      <div key={c.identifier} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-3)', overflow: 'hidden', flex: 1, minWidth: 0 }} title={label.detail}>
                          <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label.primary}</span>
                          <span style={{ display: 'block', fontSize: 9, color: 'var(--ink-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 1 }}>{label.detail}</span>
                        </span>
                        <button
                          onClick={() => handleSwitchRecording(c.identifier)}
                          disabled={switchingRecording}
                          style={{ fontFamily: 'var(--mono)', fontSize: 10, color: switchingRecording ? 'var(--ink-3)' : 'var(--rust)', background: 'none', border: 'none', cursor: switchingRecording ? 'default' : 'pointer', flexShrink: 0, padding: '2px 0' }}
                        >
                          {switchingRecording ? '...' : 'switch →'}
                        </button>
                      </div>
                      )
                    })}
                  </div>
                )}

                {archiveRecording.tracks.map((track, i) => {
                  const displayName = track.title
                    || formatArchiveTrackName(track.name.replace(/\.mp3$/i, ''))
                  const isCurrentArchiveTrack = currentTrack?.url === track.url
                  return (
                    <div
                      key={i}
                      className={`track${isCurrentArchiveTrack && isPlaying ? ' playing' : ''}`}
                      onClick={() => handlePlayArchiveTrack(i)}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handlePlayArchiveTrack(i) } }}
                      role="button"
                      tabIndex={0}
                      aria-label={`${isCurrentArchiveTrack && isPlaying ? 'Pause' : 'Play'} ${displayName}`}
                      style={{ opacity: 0.9 }}
                    >
                      <span className="num">{String(i + 1).padStart(2, '0')}</span>
                      <span className="play-dot">{isCurrentArchiveTrack && isPlaying ? <PauseIcon /> : <PlayIcon />}</span>
                      <span className="title" style={{ fontStyle: track.title ? 'normal' : 'italic' }}>
                        {displayName}
                      </span>
                      <span className="chev" style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-3)' }}>
                        {track.duration ? formatDuration(track.duration) : '—'}
                      </span>
                    </div>
                  )
                })}
                <div style={{ padding: '8px 14px', fontSize: 11, fontFamily: 'var(--mono)', textAlign: 'right', borderTop: '1px solid var(--gray)' }}>
                  <a
                    href={`https://archive.org/details/${archiveRecording.identifier}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--rust)' }}
                  >
                    View on Archive.org ↗
                  </a>
                </div>
              </div>
            )}
          </div>
        )
      })()}

      <div className="margin-note" style={{ marginTop: 18 }}>
        <span className="head">Provenance</span>
        Performance data sourced from setlist.fm. Audio recordings from Archive.org from community-contributed soundboard and audience tapes.{' '}
        {show.setlistUrl && (
          <a href={show.setlistUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--rust)' }}>
            View on setlist.fm ↗
          </a>
        )}
      </div>
    </section>
  )
}
