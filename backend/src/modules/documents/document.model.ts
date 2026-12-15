import mongoose, { type InferSchemaType, Schema } from 'mongoose'
import { normalizeOptionalText } from '../../utils/normalize.js'

export const documentTypes = ['catalog', 'price_list', 'brochure', 'image', 'other'] as const

const documentSchema = new Schema(
  {
    vendorId: {
      type: Schema.Types.ObjectId,
      ref: 'Vendor',
      required: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      set: normalizeOptionalText,
    },
    documentType: {
      type: String,
      required: true,
      enum: documentTypes,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      set: normalizeOptionalText,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'File size must be a whole number of bytes',
      },
    },
    s3Key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 1,
      set: normalizeOptionalText,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
  },
)

export type DocumentType = (typeof documentTypes)[number]
export type DocumentRecord = InferSchemaType<typeof documentSchema> & {
  _id: mongoose.Types.ObjectId
  createdAt: Date
}

export const DocumentModel =
  (mongoose.models.Document as mongoose.Model<DocumentRecord> | undefined) ??
  mongoose.model<DocumentRecord>('Document', documentSchema)
