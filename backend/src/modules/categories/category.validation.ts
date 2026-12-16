import { z } from 'zod'

const optionalQuery = (value: unknown) => (value === undefined || value === '' ? undefined : value)

const categoryName = z
  .string()
  .trim()
  .min(1, 'Enter a category name')
  .max(80)
  .refine((value) => /[\p{L}\p{N}]/u.test(value), 'Enter a valid category name')

export const createCategorySchema = z
  .object({
    name: categoryName,
  })
  .strict()

export const updateCategorySchema = z
  .object({
    name: categoryName,
  })
  .strict()

export const categoryStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict()

const queryFlag = z.preprocess((value) => {
  if (value === undefined || value === '') {
    return undefined
  }

  if (value === true || value === 'true') {
    return true
  }

  if (value === false || value === 'false') {
    return false
  }

  return value
}, z.boolean().optional())

export const listCategoriesSchema = z
  .object({
    counts: queryFlag,
    status: z.preprocess(optionalQuery, z.enum(['active', 'inactive', 'all']).optional()),
    search: z.preprocess((value) => {
      if (typeof value !== 'string') {
        return value
      }

      const trimmed = value.trim()
      return trimmed.length === 0 ? undefined : trimmed
    }, z.string().max(80).optional()),
  })
  .strict()
