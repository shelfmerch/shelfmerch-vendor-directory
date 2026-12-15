import mongoose, { type InferSchemaType, Schema } from 'mongoose'
import { normalizeCategoryName, normalizeOptionalText } from '../../utils/normalize.js'

const categorySchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      set: normalizeOptionalText,
    },
    normalizedName: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
)

categorySchema.pre('validate', function () {
  if (typeof this.name === 'string') {
    this.normalizedName = normalizeCategoryName(this.name)
  }
})

export type CategoryDocument = InferSchemaType<typeof categorySchema> & {
  _id: mongoose.Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

export const Category = (mongoose.models.Category ??
  mongoose.model('Category', categorySchema)) as mongoose.Model<CategoryDocument>
