import * as React from 'react'
import {
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { Button } from '@/components/ui/button'

interface VideoPlayerProps {
  src: string
  title: string
}

function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

const SPEEDS = [0.5, 1, 1.25, 1.5, 2] as const

export function VideoPlayer({ src, title }: VideoPlayerProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null)
  const videoRef = React.useRef<HTMLVideoElement | null>(null)

  const [playing, setPlaying] = React.useState(false)
  const [currentTime, setCurrentTime] = React.useState(0)
  const [duration, setDuration] = React.useState(0)
  const [volume, setVolume] = React.useState(1)
  const [muted, setMuted] = React.useState(false)
  const [speedIdx, setSpeedIdx] = React.useState(1)
  const [isFullscreen, setIsFullscreen] = React.useState(false)
  const [mediaError, setMediaError] = React.useState<string | null>(null)

  const togglePlay = React.useCallback(() => {
    const vid = videoRef.current
    if (!vid) return
    if (vid.paused) {
      void vid.play().catch(() => {
        setMediaError('Browser playback could not start for this video codec or container.')
      })
    } else {
      vid.pause()
    }
  }, [])

  const toggleMute = React.useCallback(() => {
    const vid = videoRef.current
    if (!vid) return
    vid.muted = !vid.muted
    setMuted(vid.muted)
  }, [])

  const toggleFullscreen = React.useCallback(() => {
    const el = containerRef.current
    if (!el) return
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => undefined)
    } else {
      void document.exitFullscreen?.().catch(() => undefined)
    }
  }, [])

  React.useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      const target = e.target
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLButtonElement ||
        target instanceof HTMLAnchorElement ||
        (target instanceof HTMLElement &&
          (target.isContentEditable || target.getAttribute('role') === 'slider'))
      ) {
        return
      }
      const vid = videoRef.current
      if (!vid) return

      const maxDuration = Number.isFinite(vid.duration) ? vid.duration : 0
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault()
        togglePlay()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        vid.currentTime = Math.min(maxDuration, vid.currentTime + 5)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        vid.currentTime = Math.max(0, vid.currentTime - 5)
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault()
        toggleMute()
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault()
        toggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [togglePlay, toggleMute, toggleFullscreen])

  const cycleSpeed = () => {
    const vid = videoRef.current
    if (!vid) return
    const nextIdx = (speedIdx + 1) % SPEEDS.length
    setSpeedIdx(nextIdx)
    vid.playbackRate = SPEEDS[nextIdx] ?? 1
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vid = videoRef.current
    if (!vid) return
    const next = Number(e.target.value)
    vid.currentTime = next
    setCurrentTime(next)
  }

  const handleVolume = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vid = videoRef.current
    if (!vid) return
    const next = Number(e.target.value)
    vid.volume = next
    vid.muted = next === 0
    setVolume(next)
    setMuted(next === 0)
  }

  const togglePip = () => {
    const vid = videoRef.current
    if (!vid || !document.pictureInPictureEnabled) return
    if (document.pictureInPictureElement) {
      void document.exitPictureInPicture?.().catch(() => undefined)
    } else {
      void vid.requestPictureInPicture?.().catch(() => undefined)
    }
  }

  return (
    <div
      ref={containerRef}
      className="flex flex-col overflow-hidden rounded-lg border border-border bg-black"
    >
      <div className="relative flex max-h-[65vh] min-h-[280px] flex-1 items-center justify-center bg-black">
        {mediaError ? (
          <div className="px-6 text-center text-zinc-200">
            <p className="text-[13.5px] font-medium">{mediaError}</p>
            <p className="mt-1 text-[12px] text-zinc-400">
              Your browser may not support this video codec natively. Use Download to play locally.
            </p>
          </div>
        ) : (
          <video
            ref={videoRef}
            src={src || undefined}
            aria-label={title}
            playsInline
            onClick={togglePlay}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() =>
              setMediaError('Unable to decode this video stream inside the browser.')
            }
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration
              setDuration(Number.isFinite(d) ? d : 0)
            }}
            className="max-h-[65vh] w-full cursor-pointer object-contain"
          />
        )}
      </div>

      {/* Controls bar */}
      <div className="space-y-2 border-t border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-zinc-100">
        <input
          type="range"
          aria-label="Seek video timeline"
          min={0}
          max={Number.isFinite(duration) ? duration : 0}
          step={0.1}
          value={currentTime}
          onChange={handleSeek}
          className="h-1.5 w-full cursor-pointer accent-white"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="text-zinc-100 hover:bg-zinc-800 hover:text-white"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </Button>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="text-zinc-100 hover:bg-zinc-800 hover:text-white"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </Button>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={handleVolume}
                className="hidden h-1 w-16 cursor-pointer accent-white sm:block"
              />
            </div>

            <span className="ml-1 font-mono text-[11.5px] tabular-nums text-zinc-400">
              {formatTimecode(currentTime)} / {formatTimecode(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={cycleSpeed}
              className="rounded px-2 py-1 font-mono text-[11.5px] text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white cursor-pointer"
              title="Playback speed"
            >
              {SPEEDS[speedIdx]}x
            </button>

            {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={togglePip}
                aria-label="Picture in Picture"
                className="text-zinc-300 hover:bg-zinc-800 hover:text-white"
              >
                <PictureInPicture2 className="h-4 w-4" />
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
