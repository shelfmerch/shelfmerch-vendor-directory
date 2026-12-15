import { apiRequest } from '@/services/api'
import type {
  DocumentType,
  SignedDocumentUrl,
  UploadAuthorization,
  VendorDocument,
} from '@/types/document'

export function listVendorDocuments(
  vendorId: string,
  signal?: AbortSignal,
): Promise<{ success: true; data: VendorDocument[] }> {
  return apiRequest(`/vendors/${vendorId}/documents`, { signal })
}

export function requestUploadUrl(
  vendorId: string,
  body: { fileName: string; mimeType: string; fileSize: number; documentType: DocumentType },
): Promise<{ success: true; data: UploadAuthorization }> {
  return apiRequest(`/vendors/${vendorId}/documents/upload-url`, { method: 'POST', body })
}

export function confirmUpload(
  vendorId: string,
  uploadId: string,
): Promise<{ success: true; data: VendorDocument }> {
  return apiRequest(`/vendors/${vendorId}/documents/confirm`, {
    method: 'POST',
    body: { uploadId },
  })
}

export function previewDocument(
  documentId: string,
): Promise<{ success: true; data: SignedDocumentUrl }> {
  return apiRequest(`/documents/${documentId}/preview`)
}

export function downloadDocument(
  documentId: string,
): Promise<{ success: true; data: SignedDocumentUrl }> {
  return apiRequest(`/documents/${documentId}/download`)
}

export function removeDocument(documentId: string): Promise<{ success: true; message: string }> {
  return apiRequest(`/documents/${documentId}`, { method: 'DELETE' })
}

export function uploadFileToStorage(
  target: UploadAuthorization,
  file: File,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const body = new FormData()

    for (const [key, value] of Object.entries(target.fields)) {
      body.append(key, value)
    }

    body.append('file', file)
    const request = new XMLHttpRequest()
    const fail = (message: string) => reject(new Error(message))

    request.open('POST', target.url)
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(event.loaded / event.total)
      }
    }
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve()
        return
      }

      fail('The file could not be uploaded.')
    }
    request.onerror = () => fail('The file could not be uploaded.')
    request.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'))
    signal.addEventListener('abort', () => request.abort(), { once: true })
    request.send(body)
  })
}
