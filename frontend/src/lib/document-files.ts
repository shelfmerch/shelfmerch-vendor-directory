import { ApiError } from '@/services/api'
import { confirmUpload, requestUploadUrl, uploadFileToStorage } from '@/services/documents'
import { documentTypes, type DocumentType } from '@/types/document'

export const maxDocumentBytes = 50 * 1024 * 1024

const extensions = new Map<string, DocumentType>([
  ['pdf', 'catalog'],
  ['xls', 'price_list'],
  ['xlsx', 'price_list'],
  ['jpg', 'image'],
  ['jpeg', 'image'],
  ['png', 'image'],
  ['webp', 'image'],
])

const mimeByExtension: Record<string, string> = {
  pdf: 'application/pdf',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

export type QueuedDocument = {
  key: string
  file: File
  documentType: DocumentType
}

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const extensionOf = (fileName: string): string => {
  const dot = fileName.lastIndexOf('.')
  return dot <= 0 ? '' : fileName.slice(dot + 1).toLowerCase()
}

export const localFileError = (file: File): string | null => {
  const extension = extensionOf(file.name)

  if (!extensions.has(extension) || file.name.includes('/') || file.name.includes('\\') || file.name.includes('..')) {
    return 'Use a PDF, Excel, JPEG, PNG, or WebP file.'
  }

  if (file.size <= 0 || file.size > maxDocumentBytes) {
    return 'Each file must be 50 MB or smaller.'
  }

  return null
}

export const suggestedDocumentType = (file: File): DocumentType =>
  extensions.get(extensionOf(file.name)) ?? 'other'

export const queueDocuments = (files: File[]): { queued: QueuedDocument[]; errors: string[] } => {
  const queued: QueuedDocument[] = []
  const errors: string[] = []

  for (const file of files) {
    const error = localFileError(file)

    if (error) {
      errors.push(`${file.name}: ${error}`)
      continue
    }

    queued.push({
      key: `${file.name}-${file.size}-${file.lastModified}-${queued.length}`,
      file,
      documentType: suggestedDocumentType(file),
    })
  }

  return { queued, errors }
}

export const isDocumentType = (value: string): value is DocumentType =>
  (documentTypes as readonly string[]).includes(value)

const messageFrom = (error: unknown): string => {
  if (error instanceof DOMException && error.name === 'AbortError') return 'Upload cancelled'
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return 'The file could not be uploaded.'
}

export async function uploadQueuedDocument(
  vendorId: string,
  item: QueuedDocument,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<string | null> {
  try {
    const extension = extensionOf(item.file.name)
    const mimeType = mimeByExtension[extension] ?? item.file.type
    const authorized = await requestUploadUrl(vendorId, {
      fileName: item.file.name,
      mimeType,
      fileSize: item.file.size,
      documentType: item.documentType,
    })

    if (signal.aborted) return 'Upload cancelled'
    await uploadFileToStorage(authorized.data, item.file, (fraction) => onProgress(fraction * 0.9), signal)
    await confirmUpload(vendorId, authorized.data.uploadId)
    onProgress(1)
    return null
  } catch (error) {
    return messageFrom(error)
  }
}

export async function uploadQueuedDocuments(
  vendorId: string,
  items: QueuedDocument[],
  onItem: (key: string, update: { progress?: number; error?: string | null; done?: boolean }) => void,
  signal: AbortSignal,
): Promise<{ failed: number }> {
  let cursor = 0
  let failed = 0

  const worker = async () => {
    while (cursor < items.length) {
      const item = items[cursor]
      cursor += 1
      if (!item || signal.aborted) return
      onItem(item.key, { progress: 0, error: null })
      const error = await uploadQueuedDocument(vendorId, item, (progress) => onItem(item.key, { progress }), signal)

      if (error) {
        failed += 1
        onItem(item.key, { error, done: false })
      } else {
        onItem(item.key, { progress: 1, error: null, done: true })
      }
    }
  }

  await Promise.all([worker(), worker()])
  return { failed }
}
