import { z } from 'zod'
import { isEmailAddress, isPhoneList } from '../../utils/normalize.js'

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id')

const requiredText = (max: number) => z.string().trim().min(1).max(max)

const phoneList = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (value) => isPhoneList(value, max),
      'Enter one or more international phone numbers, separated by commas',
    )

const hasVisibleCharacter = (value: string): boolean => /\p{L}|\p{N}/u.test(value)

const hasControlCharacter = (value: string): boolean =>
  [...value].some((character) => character.charCodeAt(0) <= 31)

const taxRegistrationNumber = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine(
    (value) => hasVisibleCharacter(value) && !hasControlCharacter(value),
    'Enter the tax registration number',
  )

const safeUrl = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => {
      try {
        const url = new URL(value)
        return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0
      } catch {
        return false
      }
    }, 'Enter an http or https link')

const email = z
  .string()
  .trim()
  .max(254)
  .refine((value) => isEmailAddress(value), 'Enter a valid email address')

const clearableText = (max: number) => z.union([requiredText(max), z.literal(''), z.null()])

const clearablePhone = (max: number) => z.union([phoneList(max), z.literal(''), z.null()])

const clearableEmail = z.union([email, z.literal(''), z.null()])

const categoryIds = z
  .array(objectId)
  .min(1, 'Select at least one category')
  .transform((ids) => [...new Set(ids)])

const optionalQuery = (value: unknown) => (value === undefined || value === '' ? undefined : value)

const queryText = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== 'string') {
      return value
    }

    const trimmed = value.trim()
    return trimmed.length === 0 ? undefined : trimmed
  }, z.string().max(max).optional())

const categoryIdQuery = z.preprocess((value) => {
  if (value === undefined || value === '') {
    return undefined
  }

  const parts = Array.isArray(value) ? value : [value]

  if (parts.some((part) => typeof part !== 'string')) {
    return value
  }

  const ids = parts
    .flatMap((part) => (part as string).split(','))
    .map((part) => part.trim())
    .filter((part) => part.length > 0)

  return ids.length > 0 ? [...new Set(ids)] : undefined
}, z.array(objectId).min(1).optional())

const vendorFields = {
  companyName: requiredText(200),
  taxRegistrationNumber: z.union([taxRegistrationNumber, z.literal(''), z.null()]).optional(),
  contactPerson: clearableText(200).optional(),
  mobileNumber: clearablePhone(200).optional(),
  alternateContactPerson: clearableText(150).optional(),
  alternateMobileNumber: clearablePhone(200).optional(),
  email: clearableEmail.optional(),
  country: clearableText(100).optional(),
  state: clearableText(100).optional(),
  pinCode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code.').nullish(),
  city: clearableText(100).optional(),
  address: clearableText(500).optional(),
  productsOffered: clearableText(2000).optional(),
  additionalNote: clearableText(2000).optional(),
  productLink: z.union([safeUrl(2048), z.literal(''), z.null()]).optional(),
  categoryIds,
  moq: clearableText(200).optional(),
  bankDetails: clearableText(2000).optional(),
}

export const createVendorSchema = z
  .object({
    ...vendorFields,
  })
  .strict()

export const updateVendorSchema = z
  .object({
    ...vendorFields,
    companyName: requiredText(200).optional(),
    categoryIds: categoryIds.optional(),
  })
  .strict()

export const vendorStatusSchema = z
  .object({
    status: z.enum(['active', 'inactive']),
  })
  .strict()

export const listVendorsSchema = z
  .object({
    page: z.preprocess(optionalQuery, z.coerce.number().int().min(1).default(1)),
    limit: z.preprocess(optionalQuery, z.coerce.number().int().min(1).max(100).default(20)),
    status: z.preprocess(optionalQuery, z.enum(['active', 'inactive']).optional()),
    sortBy: z.preprocess(
      optionalQuery,
      z
        .enum(['companyName', 'country', 'createdAt', 'updatedAt', 'contactPersonFirst'])
        .default('contactPersonFirst'),
    ),
    sortOrder: z.preprocess(optionalQuery, z.enum(['asc', 'desc']).default('desc')),
    search: queryText(100),
    categoryId: categoryIdQuery,
    country: queryText(100),
    state: queryText(100),
    city: queryText(100),
  })
  .strict()

export const filterOptionsSchema = z
  .object({
    status: z.preprocess(optionalQuery, z.enum(['active', 'inactive']).optional()),
    categoryId: categoryIdQuery,
    country: queryText(100),
    state: queryText(100),
  })
  .strict()

export type CreateVendorInput = z.infer<typeof createVendorSchema>
export type UpdateVendorInput = z.infer<typeof updateVendorSchema>
