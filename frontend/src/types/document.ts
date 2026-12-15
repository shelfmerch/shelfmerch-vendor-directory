export const documentTypes = ['catalog', 'price_list', 'brochure', 'image', 'other'] as const

export type DocumentType = (typeof documentTypes)[number]

export type VendorDocument = {
  id: string
  vendorId: string
  fileName: string
  documentType: DocumentType
  mimeType: string
  fileSize: number
  uploadedBy: { id: string; name: string }
  createdAt: string
}

export type UploadAuthorization = {
  uploadId: string
  url: string
  fields: Record<string, string>
  expiresAt: string
}

export type SignedDocumentUrl = {
  url: string
  expiresAt: string
  fileName: string
  mimeType: string
}

export const documentTypeLabels: Record<DocumentType, string> = {
  catalog: 'Catalog',
  price_list: 'Price List',
  brochure: 'Brochure',
  image: 'Image',
  other: 'Other',
}
