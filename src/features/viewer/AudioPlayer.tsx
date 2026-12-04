import * as React from 'react'
import { Music, Pause, Play, Repeat, Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface AudioPlayerProps {
  src: string
  title: string
}

function formatSecs(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export function AudioPlayer({ src, title }: AudioPlayerProps) {
  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = React.useState(false)
  const [currentTime, setCurrentTime] = React.useState(0)
  const [duration, setDuration] = React.useState(0)
  const [muted, setMuted] = React.useState(false)
  const [loop, setLoop] = React.useState(false)
  const [mediaError, setMediaError] = React.useState<string | null>(null)

  const togglePlay = () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      void audio.play().catch(() => {
        setMediaError('Browser playback is not supported for this audio format.')
      })
    } else {
      audio.pause()
    }
  }

  return (
    <div className="rounded-xl border border-border bg-surface-subtle p-6">
      <audio
        ref={audioRef}
        src={src || undefined}
        loop={loop}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => setMediaError('Unable to decode this audio file natively.')}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration
          setDuration(Number.isFinite(d) ? d : 0)
        }}
      />

      <div className="flex flex-col items-center text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-border bg-background text-foreground shadow-2xs">
          <Music className="h-7 w-7" />
        </div>
        <h3 className="mt-4 max-w-md truncate text-[15px] font-semibold text-foreground">
          {title}
        </h3>
        {mediaError && (
          <p className="mt-2 text-[12px] text-destructive">{mediaError}</p>
        )}
      </div>

      <div className="mt-6 space-y-2.5">
        <input
          type="range"
          aria-label="Seek audio"
          min={0}
          max={Number.isFinite(duration) ? duration : 0}
          step={0.1}
          value={currentTime}
          onChange={(e) => {
            const val = Number(e.target.value)
            if (audioRef.current) audioRef.current.currentTime = val
            setCurrentTime(val)
          }}
          className="h-1.5 w-full cursor-pointer accent-foreground"
        />

        <div className="flex items-center justify-between font-mono text-[11.5px] tabular-nums text-muted-foreground">
          <span>{formatSecs(currentTime)}</span>
          <span>{formatSecs(duration)}</span>
        </div>

        <div className="flex items-center justify-center gap-3 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Toggle loop"
            onClick={() => setLoop((l) => !l)}
            className={cn(loop && 'bg-accent text-foreground')}
          >
            <Repeat className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            size="icon"
            className="h-10 w-10 rounded-full"
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={muted ? 'Unmute' : 'Mute'}
            onClick={() => {
              if (!audioRef.current) return
              audioRef.current.muted = !audioRef.current.muted
              setMuted(audioRef.current.muted)
            }}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>
    </div>
  )
}
