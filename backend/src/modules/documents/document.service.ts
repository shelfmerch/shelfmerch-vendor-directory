import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { env } from '../../config/env.js'
import { AppError } from '../../utils/AppError.js'
import { redactSensitive } from '../../utils/redact.js'
import { Vendor } from '../vendors/vendor.model.js'
import { User } from '../users/user.model.js'
import { DocumentModel, type DocumentRecord } from './document.model.js'
import { confirmUploadSchema, uploadRequestSchema } from './document.validation.js'
import { assertFileContent, FilePolicyError, isPreviewable, matchDeclaredFile } from './file-policy.js'
import { contentDisposition, objectStorage, type ObjectStorage } from './storage.js'
import { DocumentUpload } from './upload.model.js'

const uploadTtlMs = 10 * 60 * 1000
const signedUrlTtlSeconds = 5 * 60
const objectIdPattern = /^[a-f\d]{24}$/i

type PublicDocument = {
  id: string
  vendorId: string
  fileName: string
  documentType: string
  mimeType: string
  fileSize: number
  uploadedBy: { id: string; name: string }
  createdAt: string
}

type DocumentRow = DocumentRecord

const maxBytes = (): number => env.S3_MAX_FILE_SIZE_MB * 1024 * 1024

const requireObjectId = (id: string, label: string): string => {
  if (!objectIdPattern.test(id)) {
    throw new AppError(`${label} id is invalid`, 400)
  }

  return id
}

const requireVendor = async (vendorId: string) => {
  requireObjectId(vendorId, 'Vendor')
  const vendor = await Vendor.findById(vendorId).select('_id')

  if (!vendor) {
    throw new AppError('Vendor not found', 404)
  }

  return vendor
}

const policyError = (error: unknown): never => {
  if (error instanceof FilePolicyError) {
    throw new AppError(error.message, 400)
  }

  throw error
}

const storage = (): ObjectStorage => objectStorage()

const guardStorage = async <T>(action: () => Promise<T>): Promise<T> => {
  try {
    return await action()
  } catch (error) {
    if (error instanceof AppError) {
      throw error
    }

    const detail = error instanceof Error ? error.message : 'storage error'
    console.error(redactSensitive(`Document storage error: ${detail}`))
    throw new AppError('Document storage is unavailable.', 503)
  }
}

export const cleanupAbandonedUploads = async (now = new Date()): Promise<void> => {
  const expired = await DocumentUpload.find({ status: 'pending', expiresAt: { $lt: now } }).limit(25)

  if (expired.length === 0) {
    return
  }

  const store = storage()

  for (const upload of expired) {
    await guardStorage(() => store.deleteObject(upload.s3Key))
    upload.status = 'rejected'
    await upload.save()
  }
}

const namesFor = async (ids: mongoose.Types.ObjectId[]): Promise<Map<string, string>> => {
  const users = await User.find({ _id: { $in: ids } }).select('name')
  return new Map(users.map((user) => [user._id.toString(), user.name]))
}

const present = (document: DocumentRow, names: Map<string, string>): PublicDocument => ({
  id: document._id.toString(),
  vendorId: document.vendorId.toString(),
  fileName: document.fileName,
  documentType: document.documentType,
  mimeType: document.mimeType,
  fileSize: document.fileSize,
  uploadedBy: {
    id: document.uploadedBy.toString(),
    name: names.get(document.uploadedBy.toString()) ?? 'Former employee',
  },
  createdAt: document.createdAt.toISOString(),
})

export const listVendorDocuments = async (vendorId: string): Promise<PublicDocument[]> => {
  await requireVendor(vendorId)
  const documents = await DocumentModel.find({ vendorId }).sort({ createdAt: -1, _id: -1 })
  const names = await namesFor(documents.map((document) => document.uploadedBy))
  return documents.map((document) => present(document as DocumentRow, names))
}

export const createUploadAuthorization = async (vendorId: string, body: unknown, userId: string) => {
  await requireVendor(vendorId)
  const input = uploadRequestSchema.parse(body)
  const declared = (() => {
    try {
      return matchDeclaredFile(input.fileName, input.mimeType)
    } catch (error) {
      return policyError(error)
    }
  })()

  if (input.fileSize > maxBytes()) {
    throw new AppError(`Files must be ${env.S3_MAX_FILE_SIZE_MB} MB or smaller.`, 400)
  }

  try {
    await cleanupAbandonedUploads()
  } catch (error) {
    if (!(error instanceof AppError) || error.statusCode !== 503) {
      throw error
    }
  }

  const key = `vendors/${vendorId}/${randomUUID()}.${declared.extension}`
  const expiresAt = new Date(Date.now() + uploadTtlMs)
  const store = storage()
  const signed = await guardStorage(() => store.presignPost({
    key,
    contentType: declared.mimeType,
    maxBytes: input.fileSize,
    expiresInSeconds: Math.floor(uploadTtlMs / 1000),
  }))
  const upload = await DocumentUpload.create({
    vendorId,
    uploadedBy: userId,
    fileName: declared.fileName,
    documentType: input.documentType,
    mimeType: declared.mimeType,
    fileSize: input.fileSize,
    s3Key: key,
    expiresAt,
    status: 'pending',
  })

  return {
    uploadId: upload._id.toString(),
    url: signed.url,
    fields: signed.fields,
    expiresAt: expiresAt.toISOString(),
  }
}

const loadUpload = async (vendorId: string, uploadId: string, userId: string) => {
  requireObjectId(vendorId, 'Vendor')
  requireObjectId(uploadId, 'Upload')
  const upload = await DocumentUpload.findById(uploadId)

  if (!upload || upload.vendorId.toString() !== vendorId) {
    throw new AppError('Upload not found', 404)
  }

  if (upload.uploadedBy.toString() !== userId) {
    throw new AppError('You cannot confirm this upload.', 403)
  }

  return upload
}

export const confirmUpload = async (vendorId: string, body: unknown, userId: string) => {
  const input = confirmUploadSchema.parse(body)
  const upload = await loadUpload(vendorId, input.uploadId, userId)

  if (upload.status === 'confirmed' && upload.documentId) {
    const existing = await DocumentModel.findById(upload.documentId)

    if (existing) {
      const names = await namesFor([existing.uploadedBy])
      return { document: present(existing as DocumentRow, names), created: false }
    }
  }

  if (upload.status === 'rejected') {
    throw new AppError('This upload was rejected.', 400)
  }

  if (upload.expiresAt.getTime() <= Date.now()) {
    throw new AppError('This upload authorization has expired.', 410)
  }

  const store = storage()
  const object = await guardStorage(() => store.readObject(upload.s3Key, maxBytes()))

  if (!object) {
    throw new AppError('The uploaded file was not found.', 400)
  }

  const declaredType = object.contentType?.split(';')[0]?.trim().toLowerCase()

  if (object.contentLength !== upload.fileSize || declaredType !== upload.mimeType) {
    await guardStorage(() => store.deleteObject(upload.s3Key))
    upload.status = 'rejected'
    await upload.save()
    throw new AppError('The uploaded file does not match the authorized file.', 400)
  }

  try {
    assertFileContent(upload.mimeType, object.body)
  } catch (error) {
    await guardStorage(() => store.deleteObject(upload.s3Key))
    upload.status = 'rejected'
    await upload.save()
    policyError(error)
  }

  const existingKey = await DocumentModel.findOne({ s3Key: upload.s3Key })

  if (existingKey) {
    upload.status = 'confirmed'
    upload.documentId = existingKey._id
    await upload.save()
    const names = await namesFor([existingKey.uploadedBy])
    return { document: present(existingKey as DocumentRow, names), created: false }
  }

  const document = await DocumentModel.create({
    vendorId: upload.vendorId,
    fileName: upload.fileName,
    documentType: upload.documentType,
    mimeType: upload.mimeType,
    fileSize: upload.fileSize,
    s3Key: upload.s3Key,
    uploadedBy: upload.uploadedBy,
  })
  upload.status = 'confirmed'
  upload.documentId = document._id
  await upload.save()
  const names = await namesFor([document.uploadedBy])
  return { document: present(document as DocumentRow, names), created: true }
}

const requireDocument = async (documentId: string) => {
  requireObjectId(documentId, 'Document')
  const document = await DocumentModel.findById(documentId)

  if (!document) {
    throw new AppError('Document not found', 404)
  }

  return document
}

const signedAccess = async (documentId: string, disposition: 'inline' | 'attachment') => {
  const document = await requireDocument(documentId)

  if (disposition === 'inline' && !isPreviewable(document.mimeType)) {
    throw new AppError('This file type cannot be previewed. Download it instead.', 400)
  }

  const url = await guardStorage(() => storage().presignGet({
    key: document.s3Key,
    expiresInSeconds: signedUrlTtlSeconds,
    responseContentType: document.mimeType,
    responseContentDisposition: contentDisposition(disposition, document.fileName),
  }))

  return {
    url,
    expiresAt: new Date(Date.now() + signedUrlTtlSeconds * 1000).toISOString(),
    fileName: document.fileName,
    mimeType: document.mimeType,
  }
}

export const previewDocument = async (documentId: string) => signedAccess(documentId, 'inline')

export const downloadDocument = async (documentId: string) => signedAccess(documentId, 'attachment')

export const removeDocument = async (documentId: string): Promise<void> => {
  const document = await requireDocument(documentId)
  await guardStorage(() => storage().deleteObject(document.s3Key))
  await DocumentModel.deleteOne({ _id: document._id })
  await DocumentUpload.updateMany(
    { s3Key: document.s3Key },
    { status: 'rejected', documentId: undefined },
  )
}
