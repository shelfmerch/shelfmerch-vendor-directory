import { z } from 'zod'
import { documentTypes } from './document.model.js'

export const uploadRequestSchema = z
  .object({
    fileName: z.string().trim().min(1).max(180),
    mimeType: z.string().trim().min(1).max(160),
    fileSize: z.number().int().positive(),
    documentType: z.enum(documentTypes),
  })
  .strict()

export const confirmUploadSchema = z
  .object({
    uploadId: z.string().regex(/^[a-f\d]{24}$/i, 'Upload id is invalid'),
  })
  .strict()
