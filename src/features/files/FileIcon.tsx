import {
  File,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  Presentation,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { FileCategory } from './types'

interface FileIconProps {
  category: FileCategory
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const CATEGORY_TONES: Record<FileCategory, string> = {
  folder: 'text-amber-600 dark:text-amber-400 bg-amber-500/12 border-amber-500/25',
  document: 'text-blue-600 dark:text-blue-400 bg-blue-500/12 border-blue-500/25',
  spreadsheet: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12 border-emerald-500/25',
  presentation: 'text-orange-600 dark:text-orange-400 bg-orange-500/12 border-orange-500/25',
  image: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/12 border-indigo-500/25',
  video: 'text-rose-600 dark:text-rose-400 bg-rose-500/12 border-rose-500/25',
  audio: 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/12 border-cyan-500/25',
  archive: 'text-violet-600 dark:text-violet-400 bg-violet-500/12 border-violet-500/25',
  code: 'text-teal-600 dark:text-teal-400 bg-teal-500/12 border-teal-500/25',
  other: 'text-slate-600 dark:text-slate-300 bg-slate-500/10 border-slate-500/20',
}

export function FileIcon({ category, size = 'md', className }: FileIconProps) {
  const Icon =
    category === 'folder'
      ? Folder
      : category === 'document'
        ? FileText
        : category === 'spreadsheet'
          ? FileSpreadsheet
          : category === 'presentation'
            ? Presentation
            : category === 'image'
              ? FileImage
              : category === 'video'
                ? FileVideo
                : category === 'audio'
                  ? FileAudio
                  : category === 'archive'
                    ? FileArchive
                    : category === 'code'
                      ? FileCode2
                      : File

  const boxClass =
    size === 'sm'
      ? 'h-6 w-6 rounded-[5px]'
      : size === 'lg'
        ? 'h-10 w-10 rounded-lg'
        : 'h-7.5 w-7.5 rounded-md'

  const iconClass =
    size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center border',
        CATEGORY_TONES[category],
        boxClass,
        className,
      )}
    >
      <Icon className={cn(iconClass, category === 'folder' && 'fill-current/10')} />
    </span>
  )
}
