import mongoose, { type InferSchemaType, Schema } from 'mongoose'
import { isEmailAddress, normalizeEmail, normalizeOptionalText } from '../../utils/normalize.js'

const invitationSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      set: normalizeOptionalText,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      set: normalizeEmail,
      validate: {
        validator: (value: string) => isEmailAddress(value),
        message: 'Email address is invalid',
      },
    },
    role: {
      type: String,
      required: true,
      enum: ['admin', 'employee'],
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    claimedAt: {
      type: Date,
      default: null,
    },
    emailSentAt: {
      type: Date,
      default: null,
    },
    emailFailedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'employee_invitations',
    timestamps: true,
  },
)

invitationSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: { acceptedAt: null, revokedAt: null },
  },
)

export type InvitationDocument = InferSchemaType<typeof invitationSchema> & {
  _id: mongoose.Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

export const Invitation = (mongoose.models.Invitation ??
  mongoose.model('Invitation', invitationSchema)) as mongoose.Model<InvitationDocument>

export const invitationTtlMs = 48 * 60 * 60 * 1000
