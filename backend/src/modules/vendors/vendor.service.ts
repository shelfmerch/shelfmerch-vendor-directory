import mongoose from 'mongoose'
import { Category } from '../categories/category.model.js'
import { AppError } from '../../utils/AppError.js'
import { Vendor, type VendorDocument } from './vendor.model.js'
import type {
  DuplicateMatch,
  DuplicateWarning,
  VendorList,
  VendorRecord,
  VendorWarnings,
} from './vendor.types.js'
import {
  createVendorSchema,
  listVendorsSchema,
  updateVendorSchema,
  vendorStatusSchema,
  type UpdateVendorInput,
} from './vendor.validation.js'

const objectIdPattern = /^[a-f\d]{24}$/i

type PopulatedRef = { _id: mongoose.Types.ObjectId; name: string }

type PopulatedVendor = {
  _id: mongoose.Types.ObjectId
  companyName: string
  contactPerson?: string
  mobileNumber: string
  whatsappNumber?: string
  email?: string
  country: string
  state?: string
  city?: string
  address?: string
  categoryIds: PopulatedRef[]
  moq?: string
  status: 'active' | 'inactive'
  createdBy: PopulatedRef | null
  updatedBy: PopulatedRef | null
  createdAt: Date
  updatedAt: Date
}

const textOrNull = (value: string | null | undefined): string | undefined => {
  if (value === undefined) {
    return undefined
  }

  return value === null || value.trim().length === 0 ? undefined : value.trim()
}

const companyKey = (value: string): string => value.trim().replace(/\s+/g, ' ').toLowerCase()

const phoneKey = (value: string | undefined): string | undefined => {
  const digits = value?.replace(/\D/g, '') ?? ''
  return digits.length > 0 ? digits : undefined
}

const emailKey = (value: string | undefined): string | undefined => {
  const normalized = value?.trim().toLowerCase()
  return normalized ? normalized : undefined
}

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const actorOf = (value: PopulatedRef | null): VendorRecord['createdBy'] => {
  if (!value?._id || typeof value.name !== 'string') {
    return null
  }

  return { id: value._id.toString(), name: value.name }
}

const toVendorRecord = (vendor: PopulatedVendor): VendorRecord => ({
  id: vendor._id.toString(),
  companyName: vendor.companyName,
  contactPerson: vendor.contactPerson ?? null,
  mobileNumber: vendor.mobileNumber,
  whatsappNumber: vendor.whatsappNumber ?? null,
  email: vendor.email ?? null,
  country: vendor.country,
  state: vendor.state ?? null,
  city: vendor.city ?? null,
  address: vendor.address ?? null,
  categories: vendor.categoryIds.map((category) => ({
    id: category._id.toString(),
    name: category.name,
  })),
  moq: vendor.moq ?? null,
  status: vendor.status,
  createdBy: actorOf(vendor.createdBy),
  updatedBy: actorOf(vendor.updatedBy),
  createdAt: vendor.createdAt.toISOString(),
  updatedAt: vendor.updatedAt.toISOString(),
})

const loadVendor = async (id: string): Promise<PopulatedVendor> => {
  if (!objectIdPattern.test(id)) {
    throw new AppError('Vendor id is invalid', 400)
  }

  const vendor = await Vendor
    .findById(id)
    .populate('categoryIds', 'name')
    .populate('createdBy', 'name')
    .populate('updatedBy', 'name')
    .lean<PopulatedVendor | null>()

  if (!vendor) {
    throw new AppError('Vendor not found', 404)
  }

  return vendor
}

const assertActiveCategories = async (ids: string[]): Promise<mongoose.Types.ObjectId[]> => {
  const found = await Category.find({ _id: { $in: ids }, isActive: true }).select('_id')
  const active = new Set(found.map((category) => category._id.toString()))

  if (ids.some((id) => !active.has(id))) {
    throw new AppError('Select at least one active category.', 400)
  }

  return ids.map((id) => new mongoose.Types.ObjectId(id))
}

const assignClearable = (
  set: Record<string, unknown>,
  unset: Record<string, 1>,
  field: string,
  value: string | null | undefined,
): void => {
  if (value === undefined) {
    return
  }

  const next = textOrNull(value)

  if (next === undefined) {
    unset[field] = 1
    return
  }

  set[field] = next
}

const findDuplicateWarnings = async (
  vendor: Pick<PopulatedVendor, 'companyName' | 'mobileNumber' | 'email'>,
  excludeId?: string,
): Promise<DuplicateWarning[]> => {
  const company = companyKey(vendor.companyName)
  const mobile = phoneKey(vendor.mobileNumber)
  const email = emailKey(vendor.email)
  const clauses: Record<string, unknown>[] = []

  if (company) {
    clauses.push({
      companyName: {
        $regex: `^${company.split(' ').map(escapeRegex).join('\\s+')}$`,
        $options: 'i',
      },
    })
  }

  if (mobile) {
    clauses.push({ mobileNumber: { $regex: `^\\D*${mobile.split('').join('\\D*')}\\D*$` } })
  }

  if (email) {
    clauses.push({ email })
  }

  if (clauses.length === 0) {
    return []
  }

  const filter: mongoose.QueryFilter<VendorDocument> = { $or: clauses }

  if (excludeId) {
    filter._id = { $ne: excludeId }
  }

  const matches = await Vendor
    .find(filter)
    .select('companyName mobileNumber email')
    .limit(10)
    .lean<Array<{ _id: mongoose.Types.ObjectId; companyName: string; mobileNumber?: string; email?: string }>>()

  return matches.flatMap((match) => {
    const matchedOn: DuplicateMatch[] = []

    if (company && companyKey(match.companyName) === company) {
      matchedOn.push('companyName')
    }

    if (mobile && phoneKey(match.mobileNumber) === mobile) {
      matchedOn.push('mobileNumber')
    }

    if (email && emailKey(match.email) === email) {
      matchedOn.push('email')
    }

    if (matchedOn.length === 0) {
      return []
    }

    return [{ id: match._id.toString(), companyName: match.companyName, matchedOn }]
  })
}

const warningsFor = async (vendor: PopulatedVendor): Promise<VendorWarnings> => ({
  duplicates: await findDuplicateWarnings(vendor, vendor._id.toString()),
})

export const createVendor = async (
  body: unknown,
  actorId: string,
): Promise<{ data: VendorRecord; warnings: VendorWarnings }> => {
  const input = createVendorSchema.parse(body)
  const categoryIds = await assertActiveCategories(input.categoryIds)
  const created = await Vendor.create({
    companyName: input.companyName,
    contactPerson: textOrNull(input.contactPerson),
    mobileNumber: input.mobileNumber,
    whatsappNumber: textOrNull(input.whatsappNumber),
    email: textOrNull(input.email)?.toLowerCase(),
    country: input.country,
    state: textOrNull(input.state),
    city: textOrNull(input.city),
    address: textOrNull(input.address),
    categoryIds,
    moq: textOrNull(input.moq),
    status: 'active',
    createdBy: actorId,
    updatedBy: actorId,
  })
  const vendor = await loadVendor(created._id.toString())

  return {
    data: toVendorRecord(vendor),
    warnings: await warningsFor(vendor),
  }
}

export const listVendors = async (query: unknown): Promise<VendorList> => {
  const input = listVendorsSchema.parse(query)
  const filter = input.status ? { status: input.status } : {}
  const direction = input.sortOrder === 'asc' ? 1 : -1
  const skip = (input.page - 1) * input.limit
  const [total, rows] = await Promise.all([
    Vendor.countDocuments(filter),
    Vendor
      .find(filter)
      .sort({ [input.sortBy]: direction, _id: direction })
      .skip(skip)
      .limit(input.limit)
      .populate('categoryIds', 'name')
      .populate('createdBy', 'name')
      .populate('updatedBy', 'name')
      .lean<PopulatedVendor[]>(),
  ])

  return {
    data: rows.map(toVendorRecord),
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / input.limit),
    },
  }
}

export const getVendor = async (id: string): Promise<VendorRecord> => toVendorRecord(await loadVendor(id))

const applyUpdate = (input: UpdateVendorInput, actorId: string) => {
  const set: Record<string, unknown> = { updatedBy: actorId }
  const unset: Record<string, 1> = {}

  if (input.companyName !== undefined) {
    set.companyName = input.companyName
  }

  if (input.mobileNumber !== undefined) {
    set.mobileNumber = input.mobileNumber
  }

  if (input.country !== undefined) {
    set.country = input.country
  }

  assignClearable(set, unset, 'contactPerson', input.contactPerson)
  assignClearable(set, unset, 'whatsappNumber', input.whatsappNumber)
  assignClearable(
    set,
    unset,
    'email',
    input.email === undefined || input.email === null ? input.email : input.email.toLowerCase(),
  )
  assignClearable(set, unset, 'state', input.state)
  assignClearable(set, unset, 'city', input.city)
  assignClearable(set, unset, 'address', input.address)
  assignClearable(set, unset, 'moq', input.moq)

  return { set, unset }
}

export const updateVendor = async (
  id: string,
  body: unknown,
  actorId: string,
): Promise<{ data: VendorRecord; warnings: VendorWarnings }> => {
  const input = updateVendorSchema.parse(body)

  if (Object.keys(input).length === 0) {
    throw new AppError('At least one field is required.', 400)
  }

  await loadVendor(id)
  const { set, unset } = applyUpdate(input, actorId)

  if (input.categoryIds) {
    set.categoryIds = await assertActiveCategories(input.categoryIds)
  }

  if (typeof set.email === 'string') {
    set.email = set.email.toLowerCase()
  }

  await Vendor.updateOne(
    { _id: id },
    {
      $set: set,
      ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
    },
    { runValidators: true },
  )
  const vendor = await loadVendor(id)

  return {
    data: toVendorRecord(vendor),
    warnings: await warningsFor(vendor),
  }
}

export const updateVendorStatus = async (
  id: string,
  body: unknown,
  actorId: string,
): Promise<VendorRecord> => {
  const input = vendorStatusSchema.parse(body)
  await loadVendor(id)
  await Vendor.updateOne({ _id: id }, { $set: { status: input.status, updatedBy: actorId } })
  return toVendorRecord(await loadVendor(id))
}
