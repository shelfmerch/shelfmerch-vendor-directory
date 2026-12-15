import mongoose, { type InferSchemaType, Schema } from 'mongoose'

const sessionSchema = new Schema(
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
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'sessions',
    timestamps: { createdAt: true, updatedAt: false },
  },
)

export type SessionDocument = InferSchemaType<typeof sessionSchema> & {
  _id: mongoose.Types.ObjectId
}

export const Session = (mongoose.models.Session ??
  mongoose.model('Session', sessionSchema)) as mongoose.Model<SessionDocument>
