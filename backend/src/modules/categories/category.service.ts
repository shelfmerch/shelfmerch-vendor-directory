import mongoose from 'mongoose'
import { Vendor } from '../vendors/vendor.model.js'
import { AppError } from '../../utils/AppError.js'
import { normalizeCategoryName } from '../../utils/normalize.js'
import type { UserRole } from '../users/user.model.js'
import { Category, type CategoryDocument } from './category.model.js'
import {
  categoryStatusSchema,
  createCategorySchema,
  listCategoriesSchema,
  updateCategorySchema,
} from './category.validation.js'

const objectIdPattern = /^[a-f\d]{24}$/i

type CategoryRecord = {
  id: string
  name: string
  isActive: boolean
  vendorCount?: number
  createdAt?: string
  updatedAt?: string
}

const displayName = (name: string): string => name.trim().replace(/\s+/g, ' ')

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const isDuplicateKey = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 11000

const lightweight = (category: CategoryDocument): CategoryRecord => ({
  id: category._id.toString(),
  name: category.name,
  isActive: category.isActive,
})

const vendorCounts = async (ids: mongoose.Types.ObjectId[]): Promise<Map<string, number>> => {
  if (ids.length === 0) {
    return new Map()
  }

  const rows = await Vendor.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
    { $match: { categoryIds: { $in: ids } } },
    { $unwind: '$categoryIds' },
    { $match: { categoryIds: { $in: ids } } },
    { $group: { _id: '$categoryIds', count: { $sum: 1 } } },
  ])

  return new Map(rows.map((row) => [row._id.toString(), row.count]))
}

const withVendorCounts = async (
  categories: CategoryDocument[],
  includeTimestamps: boolean,
): Promise<CategoryRecord[]> => {
  const counts = await vendorCounts(categories.map((category) => category._id))

  return categories.map((category) => ({
    ...lightweight(category),
    vendorCount: counts.get(category._id.toString()) ?? 0,
    ...(includeTimestamps
      ? {
          createdAt: category.createdAt.toISOString(),
          updatedAt: category.updatedAt.toISOString(),
        }
      : {}),
  }))
}

const requireCategory = async (id: string): Promise<CategoryDocument> => {
  if (!objectIdPattern.test(id)) {
    throw new AppError('Category id is invalid', 400)
  }

  const category = await Category.findById(id)

  if (!category) {
    throw new AppError('Category not found', 404)
  }

  return category
}

const assertUniqueName = async (name: string, excludeId?: string): Promise<void> => {
  const existing = await Category.findOne({
    normalizedName: normalizeCategoryName(name),
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  })

  if (existing) {
    throw new AppError('A category with that name already exists.', 409)
  }
}

export const listCategories = async (query: unknown, role: UserRole): Promise<CategoryRecord[]> => {
  const input = listCategoriesSchema.parse(query)

  if (role !== 'admin' && input.status && input.status !== 'active') {
    throw new AppError('You do not have permission to do that', 403)
  }

  const status = role === 'admin' ? (input.status ?? 'active') : 'active'
  const filter: mongoose.QueryFilter<CategoryDocument> = {}

  if (status === 'active') {
    filter.isActive = true
  }

  if (status === 'inactive') {
    filter.isActive = false
  }

  if (input.search) {
    filter.name = { $regex: escapeRegex(input.search.trim()), $options: 'i' }
  }

  const categories = await Category.find(filter).sort({ name: 1 })
  const administration = role === 'admin' && (input.status !== undefined || input.search !== undefined)

  if (administration) {
    return withVendorCounts(categories, true)
  }

  if (input.counts) {
    return withVendorCounts(categories, false)
  }

  return categories.map(lightweight)
}

export const createCategory = async (body: unknown): Promise<CategoryRecord> => {
  const input = createCategorySchema.parse(body)
  const name = displayName(input.name)
  await assertUniqueName(name)

  try {
    const category = await Category.create({ name, isActive: true })
    const [record] = await withVendorCounts([category], true)

    if (!record) {
      throw new AppError('Category not found', 404)
    }

    return record
  } catch (error) {
    if (error instanceof AppError) {
      throw error
    }

    if (isDuplicateKey(error)) {
      throw new AppError('A category with that name already exists.', 409)
    }

    throw error
  }
}

export const renameCategory = async (id: string, body: unknown): Promise<CategoryRecord> => {
  const input = updateCategorySchema.parse(body)
  const category = await requireCategory(id)
  const name = displayName(input.name)
  await assertUniqueName(name, category._id.toString())
  category.name = name
  category.normalizedName = normalizeCategoryName(name)

  try {
    await Category.updateOne(
      { _id: category._id },
      { $set: { name: category.name, normalizedName: category.normalizedName } },
      { runValidators: true },
    )
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new AppError('A category with that name already exists.', 409)
    }

    throw error
  }

  const [record] = await withVendorCounts([await requireCategory(category._id.toString())], true)

  if (!record) {
    throw new AppError('Category not found', 404)
  }

  return record
}

export const updateCategoryStatus = async (id: string, body: unknown): Promise<CategoryRecord> => {
  const input = categoryStatusSchema.parse(body)
  const category = await requireCategory(id)
  await Category.updateOne({ _id: category._id }, { $set: { isActive: input.isActive } })
  const [record] = await withVendorCounts([await requireCategory(category._id.toString())], true)

  if (!record) {
    throw new AppError('Category not found', 404)
  }

  return record
}
