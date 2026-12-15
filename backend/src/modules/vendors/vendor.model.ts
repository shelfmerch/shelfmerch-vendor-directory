import mongoose, { type InferSchemaType, Schema } from 'mongoose'
import {
  isEmailAddress,
  isInternationalPhoneNumber,
  normalizeEmail,
  normalizeOptionalText,
} from '../../utils/normalize.js'

const optionalText = {
  type: String,
  trim: true,
  set: normalizeOptionalText,
}

const vendorSchema = new Schema(
  {
    companyName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      set: normalizeOptionalText,
    },
    contactPerson: optionalText,
    mobileNumber: {
      type: String,
      required: true,
      trim: true,
      set: normalizeOptionalText,
      validate: {
        validator: (value: string) => isInternationalPhoneNumber(value),
        message: 'Mobile number must be an international phone number',
      },
    },
    whatsappNumber: {
      ...optionalText,
      validate: {
        validator: (value: string) => isInternationalPhoneNumber(value),
        message: 'WhatsApp number must be an international phone number',
      },
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      set: normalizeEmail,
      validate: {
        validator: (value: string) => isEmailAddress(value),
        message: 'Email address is invalid',
      },
    },
    country: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      set: normalizeOptionalText,
    },
    state: optionalText,
    city: optionalText,
    address: optionalText,
    categoryIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: 'Category',
        },
      ],
      required: true,
      validate: {
        validator: (value: mongoose.Types.ObjectId[]) => value.length > 0,
        message: 'At least one category is required',
      },
    },
    moq: {
      type: String,
      trim: true,
      set: (value: unknown) => {
        if (value === undefined || value === null) {
          return undefined
        }

        if (typeof value !== 'string') {
          return value
        }

        return normalizeOptionalText(value)
      },
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  },
)

vendorSchema.index({ companyName: 1 })
vendorSchema.index({ categoryIds: 1 })
vendorSchema.index({ country: 1 })
vendorSchema.index({ city: 1 })
vendorSchema.index({ status: 1 })
vendorSchema.index({ mobileNumber: 1 })
vendorSchema.index({ state: 1 })
vendorSchema.index({ createdAt: -1 })

vendorSchema.path('moq').validate({
  validator: (value: unknown) => value === undefined || value === null || typeof value === 'string',
  message: 'MOQ must be a string',
})

export type VendorStatus = 'active' | 'inactive'
export type VendorDocument = InferSchemaType<typeof vendorSchema> & {
  _id: mongoose.Types.ObjectId
}

export const Vendor = (mongoose.models.Vendor ??
  mongoose.model('Vendor', vendorSchema)) as mongoose.Model<VendorDocument>
