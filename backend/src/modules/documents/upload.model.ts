import mongoose, { type InferSchemaType, Schema } from 'mongoose'
import { documentTypes } from './document.model.js'

const uploadSchema = new Schema(
  {
    vendorId: {
      type: Schema.Types.ObjectId,
      ref: 'Vendor',
      required: true,
      index: true,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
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
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },
    s3Key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'confirmed', 'rejected'],
      default: 'pending',
    },
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'Document',
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
  },
)

export type DocumentUploadRecord = InferSchemaType<typeof uploadSchema> & {
  _id: mongoose.Types.ObjectId
}

export const DocumentUpload =
  (mongoose.models.DocumentUpload as mongoose.Model<DocumentUploadRecord> | undefined) ??
  mongoose.model<DocumentUploadRecord>('DocumentUpload', uploadSchema)
