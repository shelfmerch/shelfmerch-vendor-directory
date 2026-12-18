import { Button } from '@/components/ui/button'
import { formatFileSize } from '@/lib/document-files'
import { notify } from '@/lib/feedback'
import { ApiError } from '@/services/api'
import { downloadDocument, listVendorDocuments, previewDocument } from '@/services/documents'
import { documentTypeLabels, type VendorDocument } from '@/types/document'
import { Dialog } from 'radix-ui'
import { Check, Download, Expand, FileImage, FileSpreadsheet, FileText, FolderOpen, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

const previewable = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])

const iconFor = (mimeType: string) => {
  if (mimeType.startsWith('image/')) return FileImage
  if (mimeType.includes('sheet') || mimeType.includes('excel')) return FileSpreadsheet
  return FileText
}

const formatWhen = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

export function VendorDocuments({ vendorId }: { vendorId: string }) {
  const [state, setState] = useState<{ vendorId: string; documents?: VendorDocument[]; error?: string }>()
  const [preview, setPreview] = useState<VendorDocument | null>(null)
  const current = state?.vendorId === vendorId ? state : undefined
  const documents = current?.documents ?? []
  const loading = !current
  const error = current?.error ?? null

  useEffect(() => {
    const controller = new AbortController()
    listVendorDocuments(vendorId, controller.signal)
      .then((body) => {
        if (!controller.signal.aborted) setState({ vendorId, documents: body.data })
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        setState({
          vendorId,
          error: caught instanceof ApiError ? caught.message : 'Unable to load documents.',
        })
      })

    return () => controller.abort()
  }, [vendorId])

  const empty = !loading && !error && documents.length === 0

  return (
    <section className="min-w-0">
      <div className="mb-3">
        <h3 className="text-sm font-semibold">Catalogs & Documents</h3>
        <p className="text-xs text-neutral-500">
          {loading
            ? 'Loading documents'
            : `${documents.length} ${documents.length === 1 ? 'document' : 'documents'}`}
        </p>
      </div>
      {error ? (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {empty ? (
        <div className="document-empty">
          <div className="document-empty-icon" aria-hidden="true">
            <FolderOpen />
          </div>
          <p className="document-empty-title">No documents yet</p>
          <p className="document-empty-copy">
            Add catalogs or documents from Edit Supplier.
          </p>
        </div>
      ) : null}
      <ul className="grid gap-2">
        {documents.map((document) => {
          const Icon = iconFor(document.mimeType)
          const canView = previewable.has(document.mimeType)
          return (
            <li key={document.id} className="document-card">
              <span className="document-card-icon" aria-hidden="true">
                <Icon />
              </span>
              <div className="upload-file-main min-w-0">
                <div className="upload-file-top">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium" title={document.fileName}>
                      {document.fileName}
                    </p>
                    <p className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-neutral-500">
                      <span>{documentTypeLabels[document.documentType]}</span>
                      <span>{formatFileSize(document.fileSize)}</span>
                      <span>{formatWhen(document.createdAt)}</span>
                    </p>
                  </div>
                  <div className="document-card-actions">
                    {canView ? (
                      <button
                        type="button"
                        className="upload-icon-btn"
                        title="View"
                        aria-label={`View ${document.fileName}`}
                        onClick={() => setPreview(document)}
                      >
                        <Expand size={15} aria-hidden="true" />
                      </button>
                    ) : null}
                    <DownloadProgressButton
                      documentId={document.id}
                      fileName={document.fileName}
                      expectedSize={document.fileSize}
                    />
                  </div>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      {preview ? (
        <PreviewDialog
          document={preview}
          onClose={() => setPreview(null)}
          onDownload={() => undefined}
          downloadSlot={
            <DownloadProgressButton
              documentId={preview.id}
              fileName={preview.fileName}
              expectedSize={preview.fileSize}
            />
          }
        />
      ) : null}
    </section>
  )
}

const ringSize = 32
const ringRadius = 12
const ringCircumference = 2 * Math.PI * ringRadius

async function saveBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = window.document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

async function fetchBlobWithProgress(
  url: string,
  expectedSize: number,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const response = await fetch(url, { signal, mode: 'cors' })
  if (!response.ok) throw new Error('The file could not be downloaded.')
  if (!response.body) return response.blob()

  const total = Number(response.headers.get('content-length')) || expectedSize || 0
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let loaded = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.byteLength
    if (total > 0) {
      onProgress(Math.min(99, Math.max(1, Math.round((loaded / total) * 100))))
    } else {
      onProgress(Math.min(90, Math.max(1, Math.round(loaded / 50_000) + 1)))
    }
  }

  const bytes = new Uint8Array(loaded)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new Blob([bytes], { type: response.headers.get('content-type') ?? undefined })
}

function DownloadProgressButton({
  documentId,
  fileName,
  expectedSize,
}: {
  documentId: string
  fileName: string
  expectedSize: number
}) {
  const [percent, setPercent] = useState<number | null>(null)
  const [done, setDone] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const busy = percent !== null || done

  useEffect(() => () => abortRef.current?.abort(), [])

  const finishSuccess = () => {
    setPercent(100)
    setDone(true)
    window.setTimeout(() => {
      setPercent(null)
      setDone(false)
    }, 1400)
  }

  const start = async () => {
    if (busy) return
    const controller = new AbortController()
    abortRef.current = controller
    setDone(false)
    setPercent(1)

    try {
      const signed = await downloadDocument(documentId)
      if (controller.signal.aborted) return
      setPercent((current) => Math.max(current ?? 1, 8))

      try {
        const blob = await fetchBlobWithProgress(
          signed.data.url,
          expectedSize,
          (next) => {
            if (!controller.signal.aborted) setPercent(Math.max(8, next))
          },
          controller.signal,
        )
        if (controller.signal.aborted) return
        await saveBlob(signed.data.fileName || fileName, blob)
        if (controller.signal.aborted) return
        finishSuccess()
      } catch {
        if (controller.signal.aborted) return
        // CORS or stream failure: finish the ring, then open the signed URL.
        for (let next = 12; next <= 100; next += 8) {
          if (controller.signal.aborted) return
          setPercent(Math.min(100, next))
          await new Promise((resolve) => window.setTimeout(resolve, 20))
        }
        const link = window.document.createElement('a')
        link.href = signed.data.url
        link.rel = 'noopener'
        link.target = '_blank'
        link.click()
        if (controller.signal.aborted) return
        finishSuccess()
      }
    } catch (caught) {
      if (controller.signal.aborted) return
      setPercent(null)
      setDone(false)
      notify(caught instanceof ApiError ? caught.message : 'Unable to download the document.', 'error')
    }
  }

  return (
    <button
      type="button"
      className={`upload-icon-btn download-progress-btn${done ? ' download-progress-btn-done' : ''}`}
      title={done ? 'Downloaded' : busy ? `Downloading ${percent}%` : 'Download'}
      aria-label={
        done
          ? `${fileName} downloaded`
          : busy
            ? `Downloading ${fileName}, ${percent}%`
            : `Download ${fileName}`
      }
      aria-busy={percent !== null || undefined}
      disabled={busy}
      onClick={() => void start()}
    >
      {done ? (
        <Check size={15} className="download-progress-check" aria-hidden="true" />
      ) : percent !== null ? (
        <span className="download-progress" aria-hidden="true">
          <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={ringRadius}
              className="download-progress-track"
            />
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={ringRadius}
              className="download-progress-value"
              style={{
                strokeDasharray: ringCircumference,
                strokeDashoffset: ringCircumference * (1 - (percent ?? 0) / 100),
              }}
            />
          </svg>
          <span className="download-progress-label">{percent}</span>
        </span>
      ) : (
        <Download size={15} aria-hidden="true" />
      )}
    </button>
  )
}

function PreviewDialog({
  document,
  onClose,
  downloadSlot,
}: {
  document: VendorDocument
  onClose: () => void
  downloadSlot?: ReactNode
}) {
  const [attempt, setAttempt] = useState(0)
  const [view, setView] = useState<{ key: string; url?: string; error?: string }>()
  const viewKey = `${document.id}:${attempt}`
  const current = view?.key === viewKey ? view : undefined
  const url = current?.url ?? null
  const error = current?.error ?? null

  useEffect(() => {
    const controller = new AbortController()
    previewDocument(document.id)
      .then((body) => {
        if (!controller.signal.aborted) setView({ key: viewKey, url: body.data.url })
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        setView({
          key: viewKey,
          error: caught instanceof ApiError ? caught.message : 'Unable to preview this document.',
        })
      })

    return () => controller.abort()
  }, [document.id, viewKey])

  const image = document.mimeType.startsWith('image/')

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="document-viewer fixed top-1/2 left-1/2 z-[70] flex max-h-[calc(100dvh-1.5rem)] w-[min(52rem,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border bg-white shadow-[0_4px_16px_#00000012]"
        >
          <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <Dialog.Title className="truncate text-base font-semibold">{document.fileName}</Dialog.Title>
            <div className="flex items-center gap-1">
              {downloadSlot}
              <Dialog.Close
                type="button"
                aria-label="Close preview"
                className="grid size-8 place-items-center rounded-md hover:bg-neutral-100"
              >
                <X size={16} />
              </Dialog.Close>
            </div>
          </header>
          <div className="min-h-64 flex-1 bg-neutral-50">
            {!url && !error ? <p className="p-6 text-sm text-neutral-500">Loading preview</p> : null}
            {error ? (
              <div className="grid gap-3 p-6 text-sm">
                <p role="alert" className="text-destructive">
                  {error}
                </p>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 rounded-md px-3"
                    onClick={() => setAttempt((value) => value + 1)}
                  >
                    Try again
                  </Button>
                </div>
              </div>
            ) : null}
            {url && image ? (
              <img
                src={url}
                alt={document.fileName}
                className="mx-auto max-h-[70dvh] object-contain"
                onError={() =>
                  setView({ key: viewKey, error: 'The preview expired or could not be displayed.' })
                }
              />
            ) : null}
            {url && !image ? (
              <div className="grid gap-3">
                <iframe
                  title={document.fileName}
                  src={url}
                  className="h-[70dvh] w-full border-0 max-[800px]:h-[60dvh]"
                />
                <p className="px-4 pb-4 text-sm text-neutral-600">
                  If the PDF does not appear,{' '}
                  <a className="font-medium underline" href={url} target="_blank" rel="noopener noreferrer">
                    open it
                  </a>{' '}
                  or download it. Preview links expire after a few minutes.
                </p>
              </div>
            ) : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
