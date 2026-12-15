import { z } from 'zod'
import { isEmailAddress, isInternationalPhoneNumber } from '../../utils/normalize.js'

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id')

const requiredText = (max: number) => z.string().trim().min(1).max(max)

const phone = z
  .string()
  .trim()
  .min(7)
  .max(40)
  .refine(isInternationalPhoneNumber, 'Enter a valid international phone number')

const email = z
  .string()
  .trim()
  .max(254)
  .refine((value) => isEmailAddress(value), 'Enter a valid email address')

const clearableText = (max: number) => z.union([requiredText(max), z.literal(''), z.null()])

const clearablePhone = z.union([phone, z.literal(''), z.null()])

const clearableEmail = z.union([email, z.literal(''), z.null()])

const categoryIds = z
  .array(objectId)
  .min(1, 'Select at least one category')
  .transform((ids) => [...new Set(ids)])

const optionalQuery = (value: unknown) => (value === undefined || value === '' ? undefined : value)

export const createVendorSchema = z
  .object({
    companyName: requiredText(200),
    contactPerson: clearableText(200).optional(),
    mobileNumber: phone,
    whatsappNumber: clearablePhone.optional(),
    email: clearableEmail.optional(),
    country: requiredText(100),
    state: clearableText(100).optional(),
    city: clearableText(100).optional(),
    address: clearableText(500).optional(),
    categoryIds,
    moq: clearableText(200).optional(),
  })
  .strict()

export const updateVendorSchema = z
  .object({
    companyName: requiredText(200).optional(),
    contactPerson: clearableText(200).optional(),
    mobileNumber: phone.optional(),
    whatsappNumber: clearablePhone.optional(),
    email: clearableEmail.optional(),
    country: requiredText(100).optional(),
    state: clearableText(100).optional(),
    city: clearableText(100).optional(),
    address: clearableText(500).optional(),
    categoryIds: categoryIds.optional(),
    moq: clearableText(200).optional(),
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
      z.enum(['companyName', 'country', 'createdAt', 'updatedAt']).default('createdAt'),
    ),
    sortOrder: z.preprocess(optionalQuery, z.enum(['asc', 'desc']).default('desc')),
  })
  .strict()

export type CreateVendorInput = z.infer<typeof createVendorSchema>
export type UpdateVendorInput = z.infer<typeof updateVendorSchema>
