import * as React from 'react'
import { cn } from '@/lib/utils'

interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string | null
  alt?: string
  fallback: string
  size?: 'sm' | 'md' | 'lg'
}

export function Avatar({ src, alt, fallback, size = 'md', className, ...props }: AvatarProps) {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null)

  const dimensions =
    size === 'sm' ? 'h-6 w-6 text-[10px]' : size === 'lg' ? 'h-10 w-10 text-xs' : 'h-7.5 w-7.5 text-[11px]'

  const showImage = Boolean(src && failedSrc !== src)

  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted font-medium text-foreground select-none',
        dimensions,
        className,
      )}
      {...props}
    >
      {showImage && src ? (
        <img
          src={src}
          alt={alt ?? fallback}
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span>{fallback}</span>
      )}
    </div>
  )
}
