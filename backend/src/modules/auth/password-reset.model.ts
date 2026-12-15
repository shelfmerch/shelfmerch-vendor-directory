import mongoose, { type InferSchemaType, Schema } from 'mongoose'

const passwordResetSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'password_reset_tokens',
    timestamps: { createdAt: true, updatedAt: false },
  },
)

export type PasswordResetDocument = InferSchemaType<typeof passwordResetSchema> & {
  _id: mongoose.Types.ObjectId
}

export const PasswordReset = (mongoose.models.PasswordReset ??
  mongoose.model('PasswordReset', passwordResetSchema)) as mongoose.Model<PasswordResetDocument>
