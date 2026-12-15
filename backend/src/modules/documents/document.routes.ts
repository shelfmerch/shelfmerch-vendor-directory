import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { authenticate } from '../../middleware/authenticate.js'
import { requirePermission } from '../../middleware/authorize.js'
import { AppError } from '../../utils/AppError.js'
import {
  confirmUpload,
  createUploadAuthorization,
  downloadDocument,
  listVendorDocuments,
  previewDocument,
  removeDocument,
} from './document.service.js'

const actorId = (id: string | undefined): string => {
  if (!id) {
    throw new AppError('Authentication required', 401)
  }

  return id
}

const uploadRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  keyGenerator: (req) => req.authUser?.id ?? 'anonymous',
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many upload requests. Please try again later.',
    })
  },
})

export const vendorDocumentsRouter = Router()

vendorDocumentsRouter.get('/:id/documents', authenticate, requirePermission('documents.read'), async (req, res) => {
  const data = await listVendorDocuments(String(req.params.id))
  res.json({ success: true, data })
})

vendorDocumentsRouter.post(
  '/:id/documents/upload-url',
  authenticate,
  uploadRateLimit,
  requirePermission('documents.upload'),
  async (req, res) => {
    const data = await createUploadAuthorization(
      String(req.params.id),
      req.body,
      actorId(req.authUser?.id),
    )
    res.status(201).json({ success: true, data })
  },
)

vendorDocumentsRouter.post(
  '/:id/documents/confirm',
  authenticate,
  requirePermission('documents.upload'),
  async (req, res) => {
    const result = await confirmUpload(String(req.params.id), req.body, actorId(req.authUser?.id))
    res.status(result.created ? 201 : 200).json({
      success: true,
      message: result.created ? 'Document uploaded' : 'Document already confirmed',
      data: result.document,
    })
  },
)

export const documentsRouter = Router()

documentsRouter.get('/:id/preview', authenticate, requirePermission('documents.read'), async (req, res) => {
  const data = await previewDocument(String(req.params.id))
  res.json({ success: true, data })
})

documentsRouter.get('/:id/download', authenticate, requirePermission('documents.read'), async (req, res) => {
  const data = await downloadDocument(String(req.params.id))
  res.json({ success: true, data })
})

documentsRouter.delete('/:id', authenticate, requirePermission('documents.delete'), async (req, res) => {
  await removeDocument(String(req.params.id))
  res.json({ success: true, message: 'Document removed' })
})
