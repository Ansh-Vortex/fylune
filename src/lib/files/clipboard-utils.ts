import type { DriveItem } from '@/features/files/types'
import { downloadDriveItemBytes } from '@/lib/telegram/drive-service'

export const DEVICE_CLIPBOARD_IMAGE_MAX_BYTES = 15 * 1024 * 1024
export const DEVICE_CLIPBOARD_TEXT_MAX_BYTES = 2 * 1024 * 1024

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'json',
  'yaml',
  'yml',
  'toml',
  'xml',
  'csv',
  'log',
  'env',
  'ini',
  'conf',
  'sql',
  'html',
  'htm',
  'css',
  'scss',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'rs',
  'go',
  'java',
  'kt',
  'c',
  'cpp',
  'h',
  'hpp',
  'sh',
])

export function isTextClipboardItem(item: DriveItem): boolean {
  if (item.category === 'code') return true
  if (item.mimeType.startsWith('text/')) return true
  if (item.mimeType === 'application/json' || item.mimeType === 'application/xml') return true
  return Boolean(item.extension && TEXT_EXTENSIONS.has(item.extension.toLowerCase()))
}

async function convertImageBytesToPngBlob(bytes: Uint8Array, mimeType: string): Promise<Blob> {
  const sourceBlob = new Blob([new Uint8Array(bytes)], { type: mimeType || 'image/png' })
  if (mimeType === 'image/png') {
    return sourceBlob
  }

  const bitmap = await createImageBitmap(sourceBlob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable')
    }
    ctx.drawImage(bitmap, 0, 0)
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png'),
    )
    if (!pngBlob) {
      throw new Error('Failed converting image to PNG')
    }
    return pngBlob
  } finally {
    bitmap.close()
  }
}

export interface DeviceCopyResult {
  target: 'image' | 'text' | 'link' | 'none'
  message: string
}

/**
 * Mirrors a copied Fylune item onto the user's OS clipboard:
 * - Images (<= 15 MB) -> actual PNG image pixels (`ClipboardItem`) so you can Ctrl+V into Paint/Discord/Docs
 * - Text / Code (<= 2 MB) -> UTF-8 text contents
 * - Videos, `.exe`, archives, or large files -> direct CDN/app link (browsers block writing raw binary files to OS clipboard)
 */
export async function copyDriveItemToDeviceClipboard(
  item: DriveItem,
  directUrl?: string | null,
): Promise<DeviceCopyResult> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    return { target: 'none', message: 'Browser clipboard API unavailable here.' }
  }

  if (
    item.category === 'image' &&
    item.messageId &&
    item.sizeBytes <= DEVICE_CLIPBOARD_IMAGE_MAX_BYTES &&
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator.clipboard.write === 'function'
  ) {
    try {
      const bytes = await downloadDriveItemBytes({ messageId: item.messageId })
      const pngBlob = await convertImageBytesToPngBlob(bytes, item.mimeType)
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })])
      return {
        target: 'image',
        message: `Copied "${item.name}" to your device clipboard as an image.`,
      }
    } catch {
      // Fall through to link copy when Safari/Firefox/headless blocks binary image write
    }
  }

  if (
    isTextClipboardItem(item) &&
    item.messageId &&
    item.sizeBytes <= DEVICE_CLIPBOARD_TEXT_MAX_BYTES &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      const bytes = await downloadDriveItemBytes({ messageId: item.messageId })
      const text = new TextDecoder().decode(bytes)
      await navigator.clipboard.writeText(text)
      return {
        target: 'text',
        message: `Copied "${item.name}" contents to your device clipboard.`,
      }
    } catch {
      // Fall through to link copy
    }
  }

  const linkText = directUrl || item.name
  if (typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(linkText)
      return {
        target: 'link',
        message: directUrl
          ? `Copied "${item.name}" to Fylune clipboard and its link to your device clipboard.`
          : `Copied "${item.name}" to Fylune clipboard.`,
      }
    } catch {
      // Clipboard write permission denied
    }
  }

  return { target: 'none', message: `Copied "${item.name}" inside Fylune.` }
}

export function extractPastePayload(e: ClipboardEvent): { files: File[]; text: string | null } {
  const data = e.clipboardData
  if (!data) return { files: [], text: null }

  const files: File[] = []
  const seenNames = new Set<string>()

  for (const file of Array.from(data.files)) {
    const key = `${file.name}:${file.size}:${file.type}`
    if (!seenNames.has(key)) {
      seenNames.add(key)
      files.push(file)
    }
  }

  if (files.length === 0 && data.items) {
    let stamp = 1
    for (const entry of Array.from(data.items)) {
      if (entry.kind === 'file') {
        const file = entry.getAsFile()
        if (file) {
          const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'bin'
          const normalized =
            file.name && file.name !== 'image.png'
              ? file
              : new File(
                  [file],
                  `pasted-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}-${stamp}.${ext}`,
                  { type: file.type || 'application/octet-stream' },
                )
          stamp += 1
          files.push(normalized)
        }
      }
    }
  }

  if (files.length > 0) {
    return { files, text: null }
  }

  const rawText = data.getData('text/plain')
  const trimmed = rawText.trim()
  return { files: [], text: trimmed.length > 0 ? rawText : null }
}

export async function readOsClipboardForPaste(): Promise<{ files: File[]; text: string | null }> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    return { files: [], text: null }
  }

  if (typeof navigator.clipboard.read === 'function') {
    try {
      const items = await navigator.clipboard.read()
      const files: File[] = []
      let stamp = 1
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'))
        if (imageType) {
          const blob = await item.getType(imageType)
          const ext = imageType.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
          files.push(
            new File(
              [blob],
              `clipboard-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}-${stamp}.${ext}`,
              { type: imageType },
            ),
          )
          stamp += 1
        }
      }
      if (files.length > 0) {
        return { files, text: null }
      }
    } catch {
      // Browser denied clipboard.read permission or empty
    }
  }

  if (typeof navigator.clipboard.readText === 'function') {
    try {
      const text = await navigator.clipboard.readText()
      if (text.trim().length > 0) {
        return { files: [], text }
      }
    } catch {
      // Clipboard permission denied
    }
  }

  return { files: [], text: null }
}
