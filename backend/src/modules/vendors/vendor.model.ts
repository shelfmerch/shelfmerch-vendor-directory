import mongoose, { type InferSchemaType, Schema } from 'mongoose'
import {
  isEmailAddress,
  isPhoneList,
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
    taxRegistrationNumber: {
      ...optionalText,
      maxlength: 100,
    },
    mobileNumber: {
      ...optionalText,
      maxlength: 200,
      validate: {
        validator: (value: string) => isPhoneList(value, 200),
        message: 'Mobile number must contain international phone numbers',
      },
    },
    // Retained so older records keep unused values. Not accepted, returned, or searched by the API.
    whatsappNumber: {
      ...optionalText,
      maxlength: 200,
      validate: {
        validator: (value: string) => isPhoneList(value, 200),
        message: 'WhatsApp number must contain international phone numbers',
      },
    },
    alternateContactPerson: {
      ...optionalText,
      maxlength: 150,
    },
    alternateMobileNumber: {
      ...optionalText,
      maxlength: 200,
      validate: {
        validator: (value: string) => isPhoneList(value, 200),
        message: 'Alternative mobile number must contain international phone numbers',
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
    country: optionalText,
    state: optionalText,
    pinCode: optionalText,
    city: optionalText,
    address: optionalText,
    productsOffered: {
      ...optionalText,
      maxlength: 2000,
    },
    additionalNote: {
      ...optionalText,
      maxlength: 2000,
    },
    productLink: {
      ...optionalText,
      maxlength: 2048,
    },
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
    bankDetailsCipher: {
      type: String,
      maxlength: 20000,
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
