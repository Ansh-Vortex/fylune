import { cn } from '@/lib/utils'

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg'
  showWordmark?: boolean
  collapsed?: boolean
  className?: string
}

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  collapsed = false,
  className,
}: BrandLogoProps) {
  const boxSize =
    size === 'sm' ? 'h-6 w-6 rounded-[5px]' : size === 'lg' ? 'h-9 w-9 rounded-[8px]' : 'h-7 w-7 rounded-[6px]'

  const iconSize = size === 'sm' ? 14 : size === 'lg' ? 20 : 16

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className={cn(
          'flex shrink-0 items-center justify-center border border-zinc-800/80 bg-[#18181b] text-[#fafafa] shadow-2xs dark:border-[#27272a] dark:bg-[#09090b] dark:text-[#fafafa]',
          boxSize,
        )}
      >
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3.5 6.75C3.5 5.7835 4.2835 5 5.25 5H9.37868C9.84281 5 10.2879 5.18437 10.6161 5.51256L11.8839 6.78033C12.2121 7.10852 12.6572 7.29289 13.1213 7.29289H18.75C19.7165 7.29289 20.5 8.0764 20.5 9.04289V17.25C20.5 18.2165 19.7165 19 18.75 19H5.25C4.2835 19 3.5 18.2165 3.5 17.25V6.75Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 13H15.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      </div>
      {showWordmark && !collapsed && (
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span
            className={cn(
              'font-semibold tracking-[-0.02em] text-foreground',
              size === 'lg' ? 'text-[17px]' : 'text-[14px]',
            )}
          >
            Fylune
          </span>
        </div>
      )}
    </div>
  )
}
