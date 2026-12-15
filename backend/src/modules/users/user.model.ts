import mongoose, { type InferSchemaType, Schema } from 'mongoose'
import { isEmailAddress, normalizeEmail, normalizeOptionalText } from '../../utils/normalize.js'

const userSchema = new Schema(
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
      unique: true,
      trim: true,
      lowercase: true,
      set: normalizeEmail,
      validate: {
        validator: (value: string) => isEmailAddress(value),
        message: 'Email address is invalid',
      },
    },
    passwordHash: {
      type: String,
      required: true,
      minlength: 1,
      select: false,
    },
    role: {
      type: String,
      required: true,
      enum: ['admin', 'employee'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash
        return ret
      },
    },
    toObject: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash
        return ret
      },
    },
  },
)

export type UserRole = 'admin' | 'employee'
export type UserDocument = InferSchemaType<typeof userSchema> & {
  _id: mongoose.Types.ObjectId
}

export const User = (mongoose.models.User ??
  mongoose.model('User', userSchema)) as mongoose.Model<UserDocument>
