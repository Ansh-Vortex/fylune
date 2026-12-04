import { Skeleton } from '@/components/ui/skeleton'
import type { ViewMode } from './types'

export function FileSkeleton({ viewMode }: { viewMode: ViewMode }) {
  if (viewMode === 'grid') {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-lg border border-border-subtle bg-background p-3.5"
          >
            <Skeleton className="mb-3 h-24 w-full rounded-md" />
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-7 w-7 rounded-md" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <div className="grid grid-cols-[24px_1fr_90px_90px_110px_36px] items-center gap-3 border-b border-border-subtle bg-surface-subtle px-3.5 py-2.5">
        <Skeleton className="h-4 w-4 rounded" />
        <Skeleton className="h-3 w-24" />
        <Skeleton className="hidden h-3 w-12 sm:block" />
        <Skeleton className="hidden h-3 w-12 md:block" />
        <Skeleton className="hidden h-3 w-16 lg:block" />
        <span />
      </div>
      {Array.from({ length: 7 }).map((_, idx) => (
        <div
          key={idx}
          className="grid grid-cols-[24px_1fr_90px_90px_110px_36px] items-center gap-3 border-b border-border-subtle px-3.5 py-3 last:border-b-0"
        >
          <Skeleton className="h-4 w-4 rounded" />
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-7.5 w-7.5 rounded-md" />
            <Skeleton className="h-3.5 w-48 max-w-full" />
          </div>
          <Skeleton className="hidden h-3 w-12 sm:block" />
          <Skeleton className="hidden h-3 w-14 md:block" />
          <Skeleton className="hidden h-3 w-16 lg:block" />
          <Skeleton className="h-6 w-6 rounded-md" />
        </div>
      ))}
    </div>
  )
}
