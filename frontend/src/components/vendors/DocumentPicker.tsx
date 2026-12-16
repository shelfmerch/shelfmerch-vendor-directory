import { DirectorySelect } from '@/components/ui/DirectorySelect'
import { formatFileSize, maxDocumentBytes } from '@/lib/document-files'
import { documentTypeLabels, documentTypes, type DocumentType } from '@/types/document'
import type { QueuedDocument } from '@/lib/document-files'
import { CloudUpload, FileImage, FileSpreadsheet, FileText, Plus } from 'lucide-react'
import { useRef, type DragEvent } from 'react'

const accept = '.pdf,.xls,.xlsx,.jpg,.jpeg,.png,.webp'
const maxSizeLabel = `${Math.round(maxDocumentBytes / (1024 * 1024))} MB`

export type DocumentPickerItem = QueuedDocument & {
  progress?: number
  error?: string | null
  done?: boolean
}

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf('.')
  return dot <= 0 ? '' : name.slice(dot + 1).toLowerCase()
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
            {items.map((item) => (
              <li key={item.key} className="upload-file">
                <span className="upload-file-icon">
                  <FileKindIcon name={item.file.name} />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.file.name}</p>
                  <p className="text-xs text-neutral-500">{formatFileSize(item.file.size)}</p>
                </div>
                <button
                  type="button"
                  className="upload-remove"
                  disabled={disabled || item.done}
                  aria-label={`Remove ${item.file.name}`}
                  onClick={() => onRemove(item.key)}
                >
                  Remove
                </button>
                <div className="upload-file-type">
                  <DirectorySelect
                    label={`Document type for ${item.file.name}`}
                    className="w-full"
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
              </li>
            ))}
          </ul>
          {chooser('Add more files', true)}
        </>
      ) : null}
      {note ? <p className="upload-note">{note}</p> : null}
    </div>
  )
}
