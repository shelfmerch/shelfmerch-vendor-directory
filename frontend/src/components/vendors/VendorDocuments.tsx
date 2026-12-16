import { ConfirmDialog } from '@/components/ConfirmDialog'
import { DocumentPicker } from '@/components/vendors/DocumentPicker'
import { Button } from '@/components/ui/button'
import {
  formatFileSize,
  maxDocumentBytes,
  queueDocuments,
  uploadQueuedDocument,
  uploadQueuedDocuments,
  type QueuedDocument,
} from '@/lib/document-files'
import { notify } from '@/lib/feedback'
import { ApiError } from '@/services/api'
import {
  downloadDocument,
  listVendorDocuments,
  previewDocument,
  removeDocument,
} from '@/services/documents'
import { documentTypeLabels, type VendorDocument } from '@/types/document'
import { Dialog, DropdownMenu } from 'radix-ui'
import {
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  MoreHorizontal,
  Plus,
  Upload,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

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

export function VendorDocuments({ vendorId, isAdmin }: { vendorId: string; isAdmin: boolean }) {
  const [reloadKey, setReloadKey] = useState(0)
  const [state, setState] = useState<{ key: string; documents?: VendorDocument[]; error?: string }>()
  const [uploadOpen, setUploadOpen] = useState(false)
  const [preview, setPreview] = useState<VendorDocument | null>(null)
  const [removing, setRemoving] = useState<VendorDocument | null>(null)
  const [pending, setPending] = useState(false)
  const listKey = `${vendorId}:${reloadKey}`
  const current = state?.key === listKey ? state : undefined
  const documents = current?.documents ?? []
  const loading = !current
  const error = current?.error ?? null

  useEffect(() => {
    const controller = new AbortController()
    listVendorDocuments(vendorId, controller.signal)
      .then((body) => {
        if (!controller.signal.aborted) setState({ key: listKey, documents: body.data })
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        setState({
          key: listKey,
          error: caught instanceof ApiError ? caught.message : 'Unable to load documents.',
        })
      })

    return () => controller.abort()
  }, [vendorId, listKey])

  const openDownload = async (documentId: string) => {
    try {
      const body = await downloadDocument(documentId)
      const link = window.document.createElement('a')
      link.href = body.data.url
      link.rel = 'noopener'
      link.target = '_blank'
      link.click()
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Unable to download the document.', 'error')
    }
  }

  const confirmRemove = async () => {
    if (!removing) return
    setPending(true)

    try {
      await removeDocument(removing.id)
      notify('Document removed')
      setRemoving(null)
      setReloadKey((value) => value + 1)
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Unable to remove the document.', 'error')
    } finally {
      setPending(false)
    }
  }

  const empty = !loading && !error && documents.length === 0
  const showHeaderUpload = isAdmin && !loading && !error && documents.length > 0

  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Catalogs & Documents</h3>
          <p className="text-xs text-neutral-500">
            {loading ? 'Loading documents' : `${documents.length} ${documents.length === 1 ? 'document' : 'documents'}`}
          </p>
        </div>
        {showHeaderUpload ? (
          <Button type="button" className="h-8 rounded-md px-2.5" onClick={() => setUploadOpen(true)}>
            <Plus /> Upload Documents
          </Button>
        ) : null}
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
          {isAdmin ? (
            <>
              <p className="document-empty-copy">Upload catalogs, price lists or product images.</p>
              <Button
                type="button"
                className="document-empty-upload h-8 rounded-md px-3"
                onClick={() => setUploadOpen(true)}
              >
                <Upload /> Upload Documents
              </Button>
              <p className="document-empty-meta">
                PDF, Excel, JPEG, PNG, or WebP · Max {formatFileSize(maxDocumentBytes)} per file
              </p>
            </>
          ) : (
            <p className="document-empty-copy">No catalogs or documents have been added for this vendor.</p>
          )}
        </div>
      ) : null}
      <ul className="grid gap-2">
        {documents.map((document) => {
          const Icon = iconFor(document.mimeType)
          return (
            <li key={document.id} className="flex items-start gap-3 rounded-lg border px-3 py-2.5">
              <Icon className="mt-0.5 size-4 shrink-0 text-neutral-500" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium break-words [overflow-wrap:anywhere]" title={document.fileName}>
                  {document.fileName}
                </p>
                <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-neutral-500">
                  <span>{documentTypeLabels[document.documentType]}</span>
                  <span>{formatFileSize(document.fileSize)}</span>
                  <span>{formatWhen(document.createdAt)}</span>
                  <span className="max-w-full truncate" title={document.uploadedBy.name}>
                    {document.uploadedBy.name}
                  </span>
                </p>
              </div>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger
                  type="button"
                  aria-label={`Actions for ${document.fileName}`}
                  className="grid size-8 shrink-0 place-items-center rounded-md text-neutral-600 hover:bg-neutral-100"
                >
                  <MoreHorizontal size={16} />
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={4}
                    className="z-[60] min-w-36 rounded-lg border bg-white p-1 text-sm shadow-[0_4px_16px_#00000012]"
                  >
                    {previewable.has(document.mimeType) ? (
                      <MenuItem onSelect={() => setPreview(document)}>Preview</MenuItem>
                    ) : null}
                    <MenuItem onSelect={() => void openDownload(document.id)}>Download</MenuItem>
                    {isAdmin ? <MenuItem onSelect={() => setRemoving(document)}>Remove</MenuItem> : null}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </li>
          )
        })}
      </ul>
      {uploadOpen ? (
        <UploadDialog
          vendorId={vendorId}
          onClose={() => setUploadOpen(false)}
          onUploaded={() => setReloadKey((value) => value + 1)}
        />
      ) : null}
      {preview ? (
        <PreviewDialog document={preview} onClose={() => setPreview(null)} onDownload={() => void openDownload(preview.id)} />
      ) : null}
      {removing ? (
        <ConfirmDialog
          title="Remove document"
          body={`${removing.fileName} will be removed for every ShelfMerch employee. The vendor record stays.`}
          confirmLabel="Remove"
          pending={pending}
          onCancel={() => {
            if (!pending) setRemoving(null)
          }}
          onConfirm={() => void confirmRemove()}
        />
      ) : null}
    </section>
  )
}

function MenuItem({ children, onSelect }: { children: string; onSelect: () => void }) {
  return (
    <DropdownMenu.Item
      className="cursor-pointer rounded-md px-2 py-1.5 outline-none data-highlighted:bg-neutral-100"
      onSelect={onSelect}
    >
      {children}
    </DropdownMenu.Item>
  )
}

type Row = QueuedDocument & {
  progress: number
  error: string | null
  done: boolean
}

function UploadDialog({
  vendorId,
  onClose,
  onUploaded,
}: {
  vendorId: string
  onClose: () => void
  onUploaded: () => void
}) {
  const [rows, setRows] = useState<Row[]>([])
  const [notice, setNotice] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const addFiles = (files: File[]) => {
    const next = queueDocuments(files)
    setNotice(next.errors[0] ?? null)
    setRows((current) => [
      ...current,
      ...next.queued.map((item) => ({ ...item, progress: 0, error: null, done: false })),
    ])
  }

  const uploadRow = async (row: Row) => {
    const controller = new AbortController()
    abortRef.current = controller
    setRows((current) => current.map((item) => (item.key === row.key ? { ...item, progress: 0, error: null } : item)))
    const error = await uploadQueuedDocument(
      vendorId,
      row,
      (progress) => {
        setRows((current) => current.map((item) => (item.key === row.key ? { ...item, progress } : item)))
      },
      controller.signal,
    )
    setRows((current) =>
      current.map((item) =>
        item.key === row.key ? { ...item, progress: error ? item.progress : 1, error, done: !error } : item,
      ),
    )
    if (!error) onUploaded()
    return !error
  }

  const uploadAll = async () => {
    if (uploading) return
    const pending = rows.filter((row) => !row.done)
    if (pending.length === 0) return
    const controller = new AbortController()
    abortRef.current = controller
    setUploading(true)
    setNotice(null)
    const result = await uploadQueuedDocuments(
      vendorId,
      pending,
      (key, update) => {
        setRows((current) =>
          current.map((item) =>
            item.key === key
              ? {
                  ...item,
                  progress: update.progress ?? item.progress,
                  error: update.error === undefined ? item.error : update.error,
                  done: update.done ?? item.done,
                }
              : item,
          ),
        )
      },
      controller.signal,
    )
    setUploading(false)
    if (!controller.signal.aborted && result.failed === 0) {
      notify('Documents uploaded')
      onUploaded()
      onClose()
      return
    }
    if (result.failed < pending.length) onUploaded()
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !uploading) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/25" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-[70] max-h-[min(36rem,calc(100dvh-1.5rem))] w-[min(32rem,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border bg-white text-sm shadow-[0_4px_16px_#00000012]"
        >
          <header className="flex items-center justify-between border-b px-4 py-3">
            <Dialog.Title className="text-base font-semibold">Upload Documents</Dialog.Title>
            <Dialog.Close
              type="button"
              aria-label="Close"
              disabled={uploading}
              className="grid size-8 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100"
            >
              <X size={16} />
            </Dialog.Close>
          </header>
          <div className="px-4 py-4">
            <DocumentPicker
              items={rows}
              error={notice}
              disabled={uploading}
              onAdd={addFiles}
              onRemove={(key) => setRows((current) => current.filter((item) => item.key !== key))}
              onTypeChange={(key, documentType) =>
                setRows((current) => current.map((item) => (item.key === key ? { ...item, documentType } : item)))
              }
              onRetry={(key) => {
                const row = rows.find((item) => item.key === key)
                if (row) void uploadRow(row)
              }}
            />
          </div>
          <div className="flex justify-end gap-2 border-t px-4 py-3">
            <Button
              type="button"
              variant="outline"
              className="h-9 rounded-md px-3"
              disabled={uploading}
              onClick={() => {
                abortRef.current?.abort()
                onClose()
              }}
            >
              Cancel
            </Button>
            <Button type="button" className="h-9 rounded-md px-3" busy={uploading} onClick={() => void uploadAll()}>
              Upload Documents
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function PreviewDialog({
  document,
  onClose,
  onDownload,
}: {
  document: VendorDocument
  onClose: () => void
  onDownload: () => void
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
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="document-viewer fixed top-1/2 left-1/2 z-[70] flex max-h-[calc(100dvh-1.5rem)] w-[min(52rem,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border bg-white shadow-[0_4px_16px_#00000012]"
        >
          <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <Dialog.Title className="truncate text-base font-semibold">{document.fileName}</Dialog.Title>
            <div className="flex items-center gap-1">
              <button type="button" className="grid size-8 place-items-center rounded-md hover:bg-neutral-100" aria-label="Download" onClick={onDownload}>
                <Download size={16} />
              </button>
              <Dialog.Close type="button" aria-label="Close preview" className="grid size-8 place-items-center rounded-md hover:bg-neutral-100">
                <X size={16} />
              </Dialog.Close>
            </div>
          </header>
          <div className="min-h-64 flex-1 bg-neutral-50">
            {!url && !error ? <p className="p-6 text-sm text-neutral-500">Loading preview</p> : null}
            {error ? (
              <div className="grid gap-3 p-6 text-sm">
                <p role="alert" className="text-destructive">{error}</p>
                <div>
                  <Button type="button" variant="outline" className="h-8 rounded-md px-3" onClick={() => setAttempt((value) => value + 1)}>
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
                onError={() => setView({ key: viewKey, error: 'The preview expired or could not be displayed.' })}
              />
            ) : null}
            {url && !image ? (
              <div className="grid gap-3">
                <iframe title={document.fileName} src={url} className="h-[70dvh] w-full border-0 max-[800px]:h-[60dvh]" />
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
