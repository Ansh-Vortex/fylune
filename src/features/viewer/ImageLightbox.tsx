import * as React from 'react'
import { RotateCw, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ImageLightboxProps {
  src: string
  alt: string
}

export function ImageLightbox({ src, alt }: ImageLightboxProps) {
  const [zoom, setZoom] = React.useState(1)
  const [rotation, setRotation] = React.useState(0)
  const canvasRef = React.useRef<HTMLDivElement | null>(null)

  React.useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const delta = e.deltaY < 0 ? 0.15 : -0.15
      setZoom((prev) => Math.min(3.5, Math.max(0.4, Number((prev + delta).toFixed(2)))))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface-subtle">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-border-subtle bg-background px-3 py-2">
        <span className="font-mono text-[11.5px] tabular-nums text-muted-foreground">
          Zoom {Math.round(zoom * 100)}%
        </span>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.25).toFixed(2))))}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.25).toFixed(2))))}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Rotate 90 degrees"
            onClick={() => setRotation((r) => (r + 90) % 360)}
          >
            <RotateCw className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Reset view"
            onClick={() => {
              setZoom(1)
              setRotation(0)
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={canvasRef}
        className="flex h-[62vh] min-h-[280px] overflow-auto p-6"
      >
        <img
          src={src}
          alt={alt}
          style={{
            width: zoom === 1 ? undefined : `${Math.round(zoom * 100)}%`,
            maxWidth: zoom > 1 ? 'none' : '100%',
            maxHeight: zoom > 1 ? 'none' : '100%',
            transform: rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
          }}
          className="m-auto h-auto rounded object-contain transition-[width,transform] duration-150 select-none"
        />
      </div>
    </div>
  )
}
