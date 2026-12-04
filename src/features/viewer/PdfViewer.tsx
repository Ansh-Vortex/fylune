import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface PdfViewerProps {
  src: string
  title: string
  onDownload: () => void
}

export function PdfViewer({ src, title, onDownload }: PdfViewerProps) {
  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface-subtle">
      <div className="h-[64vh] min-h-[340px] w-full">
        <iframe src={src} title={title} className="h-full w-full border-0 bg-white" />
      </div>
      <div className="flex items-center justify-between border-t border-border-subtle bg-background px-3.5 py-2 text-[12px] text-muted-foreground">
        <span>Inline PDF preview</span>
        <Button type="button" variant="outline" size="sm" onClick={onDownload}>
          <Download className="h-3.5 w-3.5" />
          Download PDF
        </Button>
      </div>
    </div>
  )
}
