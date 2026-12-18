import { DirectorySelect } from '@/components/ui/DirectorySelect'
import { formatFileSize, maxDocumentBytes } from '@/lib/document-files'
import { documentTypeLabels, documentTypes, type DocumentType } from '@/types/document'
import type { QueuedDocument } from '@/lib/document-files'
import { CloudUpload, Download, Expand, FileImage, FileSpreadsheet, FileText, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent } from 'react'

const accept = '.pdf,.xls,.xlsx,.jpg,.jpeg,.png,.webp'
const maxSizeLabel = `${Math.round(maxDocumentBytes / (1024 * 1024))} MB`
const localPreviewable = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])

export type DocumentPickerItem = QueuedDocument & {
  progress?: number
  error?: string | null
  done?: boolean
}

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf('.')
  return dot <= 0 ? '' : name.slice(dot + 1).toLowerCase()
}

const openLocalFile = (file: File) => {
  const url = URL.createObjectURL(file)
  const link = window.document.createElement('a')
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

const downloadLocalFile = (file: File) => {
  const url = URL.createObjectURL(file)
  const link = window.document.createElement('a')
  link.href = url
  link.download = file.name
  link.rel = 'noopener'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

function FileKindIcon({ name }: { name: string }) {
  const extension = extensionOf(name)
  if (extension === 'pdf') return <FileText aria-hidden="true" />
  if (extension === 'xls' || extension === 'xlsx') return <FileSpreadsheet aria-hidden="true" />
  if (extension === 'jpg' || extension === 'jpeg' || extension === 'png' || extension === 'webp') {
    return <FileImage aria-hidden="true" />
  }
  return <FileText aria-hidden="true" />
}

function FileThumb({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null)
  const isImage = file.type.startsWith('image/')

  useEffect(() => {
    if (!isImage) return
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file, isImage])

  if (isImage && url) {
    return <img src={url} alt="" className="upload-file-thumb-image" />
  }

  return <FileKindIcon name={file.name} />
}

export function DocumentPicker({
  items,
  error,
  disabled = false,
  note,
  onAdd,
  onRemove,
  onTypeChange,
  onRetry,
}: {
  items: DocumentPickerItem[]
  error?: string | null
  disabled?: boolean
  note?: string
  onAdd: (files: File[]) => void
  onRemove: (key: string) => void
  onTypeChange: (key: string, documentType: DocumentType) => void
  onRetry?: (key: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const typeOptions = Object.fromEntries(documentTypes.map((type) => [type, documentTypeLabels[type]])) as Record<
    DocumentType,
    string
  >

  const openPicker = () => {
    if (!disabled) inputRef.current?.click()
  }

  const takeFiles = (files: FileList | null) => {
    if (!files || disabled) return
    onAdd([...files])
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    if (!disabled) takeFiles(event.dataTransfer.files)
  }

  const chooser = (label: string, compact = false) => (
    <button
      type="button"
      className={compact ? 'upload-more' : 'upload-drop'}
      disabled={disabled}
      onClick={openPicker}
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
    >
      {compact ? (
        <>
          <Plus aria-hidden="true" />
          {label}
        </>
      ) : (
        <>
          <CloudUpload aria-hidden="true" />
          <strong className="upload-heading-desktop">Drag and drop files here</strong>
          <strong className="upload-heading-mobile">Tap to upload files</strong>
          <p>PDF, Excel and images</p>
          <p>Maximum {maxSizeLabel} per file</p>
          <span className="upload-browse">{label}</span>
        </>
      )}
    </button>
  )

  return (
    <div className="grid gap-3">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={accept}
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          takeFiles(event.target.files)
          event.target.value = ''
        }}
      />
      {items.length === 0 ? chooser('Browse files') : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {items.length > 0 ? (
        <>
          <ul className="grid gap-2" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
            {items.map((item) => {
              const canView = localPreviewable.has(item.file.type)
              return (
                <li key={item.key} className="upload-file">
                  <span className="upload-file-thumb" aria-hidden="true">
                    <FileThumb file={item.file} />
                  </span>
                  <div className="upload-file-main min-w-0">
                    <div className="upload-file-top">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium" title={item.file.name}>
                          {item.file.name}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-500">{formatFileSize(item.file.size)}</p>
                      </div>
                      <div className="upload-file-actions">
                        {canView ? (
                          <button
                            type="button"
                            className="upload-icon-btn"
                            disabled={disabled}
                            aria-label={`View ${item.file.name}`}
                            title="View"
                            onClick={() => openLocalFile(item.file)}
                          >
                            <Expand size={15} aria-hidden="true" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="upload-icon-btn"
                          disabled={disabled}
                          aria-label={`Download ${item.file.name}`}
                          title="Download"
                          onClick={() => downloadLocalFile(item.file)}
                        >
                          <Download size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="upload-icon-btn upload-icon-btn-danger"
                          disabled={disabled || item.done}
                          aria-label={`Remove ${item.file.name}`}
                          title="Remove"
                          onClick={() => onRemove(item.key)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="upload-file-type">
                      <DirectorySelect
                        label={`Document type for ${item.file.name}`}
                        className="w-full max-w-[12rem]"
                        value={item.documentType}
                        options={typeOptions}
                        onChange={(documentType) => onTypeChange(item.key, documentType)}
                      />
                    </div>
                    {item.progress !== undefined && (item.progress > 0 || item.done) ? (
                      <div className="upload-file-progress" aria-hidden="true">
                        <div style={{ width: `${Math.round(item.progress * 100)}%` }} />
                      </div>
                    ) : null}
                    {item.error ? (
                      <div className="upload-file-error">
                        <p role="alert">{item.error}</p>
                        {onRetry ? (
                          <button type="button" disabled={disabled} onClick={() => onRetry(item.key)}>
                            Retry
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                    {item.done ? <p className="upload-file-done">Uploaded</p> : null}
                  </div>
                </li>
              )
            })}
          </ul>
          {chooser('Add more files', true)}
        </>
      ) : null}
      {note ? <p className="upload-note">{note}</p> : null}
    </div>
  )
}
