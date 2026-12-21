import mongoose from 'mongoose'
import { Category } from '../categories/category.model.js'
import { AppError } from '../../utils/AppError.js'
import { phoneDigitKeys } from '../../utils/normalize.js'
import {
  bankDetailsKeyConfigured,
  decryptBankDetails,
  encryptBankDetails,
} from './bank-details.js'
import { Vendor, type VendorDocument } from './vendor.model.js'
import type {
  DuplicateMatch,
  DuplicateWarning,
  VendorFilterOptions,
  VendorList,
  VendorRecord,
  VendorWarnings,
} from './vendor.types.js'
import {
  createVendorSchema,
  filterOptionsSchema,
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
  taxRegistrationNumber?: string
  contactPerson?: string
  mobileNumber?: string
  alternateContactPerson?: string
  alternateMobileNumber?: string
  email?: string
  country?: string
  state?: string
  city?: string
  pinCode?: string
  address?: string
  categoryIds: PopulatedRef[]
  productsOffered?: string
  additionalNote?: string
  productLink?: string
  moq?: string
  bankDetailsCipher?: string
  status: 'active' | 'inactive'
  createdBy: PopulatedRef | null
  updatedBy: PopulatedRef | null
  createdAt: Date
  updatedAt: Date
}

type Actor = {
  id: string
  role: 'admin' | 'employee'
}

const textOrNull = (value: string | null | undefined): string | undefined => {
  if (value === undefined) {
    return undefined
  }

  return value === null || value.trim().length === 0 ? undefined : value.trim()
}

const companyKey = (value: string): string => value.trim().replace(/\s+/g, ' ').toLowerCase()

const phonePattern = (digits: string): { $regex: string } => ({
  $regex: `(^|\\D)${digits.split('').join('\\D*')}(\\D|$)`,
})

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

type BankView = 'omit' | 'state' | 'reveal'

const bankFields = (vendor: PopulatedVendor, view: BankView): Partial<VendorRecord> => {
  if (view === 'omit') {
    return {}
  }

  if (!vendor.bankDetailsCipher) {
    return view === 'reveal'
      ? { bankDetails: null, bankDetailsState: 'empty' }
      : { bankDetailsState: 'empty' }
  }

  const bankDetails = decryptBankDetails(vendor.bankDetailsCipher)

  if (bankDetails === null) {
    return view === 'reveal'
      ? { bankDetails: null, bankDetailsState: 'locked' }
      : { bankDetailsState: 'locked' }
  }

  return view === 'reveal'
    ? { bankDetails, bankDetailsState: 'available' }
    : { bankDetailsState: 'available' }
}

const toVendorRecord = (vendor: PopulatedVendor, bankView: BankView = 'omit'): VendorRecord => {
  const record: VendorRecord = {
    id: vendor._id.toString(),
    companyName: vendor.companyName,
    taxRegistrationNumber: vendor.taxRegistrationNumber ?? null,
    contactPerson: vendor.contactPerson ?? null,
    mobileNumber: vendor.mobileNumber ?? null,
    alternateContactPerson: vendor.alternateContactPerson ?? null,
    alternateMobileNumber: vendor.alternateMobileNumber ?? null,
    email: vendor.email ?? null,
    country: vendor.country ?? null,
    state: vendor.state ?? null,
    pinCode: vendor.pinCode ?? null,
    city: vendor.city ?? null,
    address: vendor.address ?? null,
    categories: vendor.categoryIds.map((category) => ({
      id: category._id.toString(),
      name: category.name,
    })),
    productsOffered: vendor.productsOffered ?? null,
    additionalNote: vendor.additionalNote ?? null,
    productLink: vendor.productLink ?? null,
    moq: vendor.moq ?? null,
    status: vendor.status,
    createdBy: actorOf(vendor.createdBy),
    updatedBy: actorOf(vendor.updatedBy),
    createdAt: vendor.createdAt.toISOString(),
    updatedAt: vendor.updatedAt.toISOString(),
    ...bankFields(vendor, bankView),
  }

  return record
}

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

const resolveCategoryUpdate = async (
  ids: string[],
  retainedIds: string[],
): Promise<mongoose.Types.ObjectId[]> => {
  const retained = new Set(retainedIds)
  const found = await Category.find({ _id: { $in: ids } }).select('_id isActive')
  const byId = new Map(found.map((category) => [category._id.toString(), category.isActive]))

  if (ids.some((id) => !byId.has(id) || (byId.get(id) === false && !retained.has(id)))) {
    throw new AppError('Select at least one active category.', 400)
  }

  return ids.map((id) => new mongoose.Types.ObjectId(id))
}

const exactText = (value: string): { $regex: string; $options: 'i' } => ({
  $regex: `^${value.trim().replace(/\s+/g, ' ').split(' ').map(escapeRegex).join('\\s+')}$`,
  $options: 'i',
})

const containsText = (value: string): { $regex: string; $options: 'i' } => ({
  $regex: escapeRegex(value.trim()),
  $options: 'i',
})

const searchClauses = async (search: string): Promise<mongoose.QueryFilter<VendorDocument>[]> => {
  const pattern = containsText(search)
  const clauses: mongoose.QueryFilter<VendorDocument>[] = [
    { companyName: pattern },
    { contactPerson: pattern },
    { mobileNumber: pattern },
    { alternateContactPerson: pattern },
    { alternateMobileNumber: pattern },
    { email: pattern },
    { country: pattern },
    { state: pattern },
    { city: pattern },
    { productsOffered: pattern },
    { additionalNote: pattern },
    { taxRegistrationNumber: pattern },
  ]
  const digits = search.replace(/\D/g, '')

  if (digits.length >= 3) {
    const flexiblePhone = { $regex: digits.split('').join('\\D*') }
    clauses.push({ mobileNumber: flexiblePhone })
    clauses.push({ alternateMobileNumber: flexiblePhone })
  }

  const categories = await Category.find({ name: pattern }).select('_id')

  if (categories.length > 0) {
    clauses.push({ categoryIds: { $in: categories.map((category) => category._id) } })
  }

  return clauses
}

const vendorFilter = async (input: {
  status?: 'active' | 'inactive'
  search?: string
  categoryId?: string[]
  country?: string
  state?: string
  city?: string
}): Promise<mongoose.QueryFilter<VendorDocument>> => {
  const clauses: mongoose.QueryFilter<VendorDocument>[] = []

  if (input.status) {
    clauses.push({ status: input.status })
  }

  if (input.country) {
    clauses.push({ country: exactText(input.country) })
  }

  if (input.state) {
    clauses.push({ state: exactText(input.state) })
  }

  if (input.city) {
    clauses.push({ city: exactText(input.city) })
  }

  if (input.categoryId && input.categoryId.length > 0) {
    clauses.push({
      categoryIds: { $in: input.categoryId.map((id) => new mongoose.Types.ObjectId(id)) },
    })
  }

  if (input.search) {
    clauses.push({ $or: await searchClauses(input.search) })
  }

  return clauses.length === 0 ? {} : { $and: clauses }
}

const sortedValues = (values: unknown[]): string[] =>
  [
    ...new Set(
      values
        .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
        .map((value) => value.trim()),
    ),
  ].sort((left, right) => left.localeCompare(right, 'en', { sensitivity: 'base' }))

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
  vendor: Pick<PopulatedVendor, 'companyName' | 'mobileNumber' | 'alternateMobileNumber' | 'email'>,
  excludeId?: string,
): Promise<DuplicateWarning[]> => {
  const company = companyKey(vendor.companyName)
  const mobileKeys = phoneDigitKeys(vendor.mobileNumber)
  const alternateKeys = phoneDigitKeys(vendor.alternateMobileNumber)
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

  for (const digits of mobileKeys) {
    clauses.push({ mobileNumber: phonePattern(digits) })
    clauses.push({ alternateMobileNumber: phonePattern(digits) })
  }

  for (const digits of alternateKeys) {
    clauses.push({ mobileNumber: phonePattern(digits) })
    clauses.push({ alternateMobileNumber: phonePattern(digits) })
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
    .select('companyName mobileNumber alternateMobileNumber email')
    .limit(10)
    .lean<Array<{
      _id: mongoose.Types.ObjectId
      companyName: string
      mobileNumber?: string
      alternateMobileNumber?: string
      email?: string
    }>>()

  return matches.flatMap((match) => {
    const matchedOn: DuplicateMatch[] = []
    const matchMobile = phoneDigitKeys(match.mobileNumber)
    const matchAlternate = phoneDigitKeys(match.alternateMobileNumber)

    if (company && companyKey(match.companyName) === company) {
      matchedOn.push('companyName')
    }

    if (mobileKeys.some((digits) => matchMobile.includes(digits))) {
      matchedOn.push('mobileNumber')
    }

    if (
      alternateKeys.some((digits) => matchAlternate.includes(digits) || matchMobile.includes(digits)) ||
      mobileKeys.some((digits) => matchAlternate.includes(digits))
    ) {
      matchedOn.push('alternateMobileNumber')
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

const bankCipherFor = (value: string | null | undefined, role: Actor['role']): string | null | undefined => {
  if (value === undefined) {
    return undefined
  }

  if (role !== 'admin') {
    throw new AppError('Bank details are restricted to administrators.', 403)
  }

  if (!bankDetailsKeyConfigured()) {
    throw new AppError('Bank detail storage is not configured.', 503)
  }

  const text = textOrNull(value)
  return text ? encryptBankDetails(text) : null
}

export const createVendor = async (
  body: unknown,
  actor: Actor,
): Promise<{ data: VendorRecord; warnings: VendorWarnings }> => {
  const input = createVendorSchema.parse(body)
  const bankDetailsCipher = bankCipherFor(input.bankDetails, actor.role)
  const categoryIds = await assertActiveCategories(input.categoryIds)
  const created = await Vendor.create({
    companyName: input.companyName,
    taxRegistrationNumber: textOrNull(input.taxRegistrationNumber),
    contactPerson: textOrNull(input.contactPerson),
    mobileNumber: textOrNull(input.mobileNumber),
    alternateContactPerson: textOrNull(input.alternateContactPerson),
    alternateMobileNumber: textOrNull(input.alternateMobileNumber),
    email: textOrNull(input.email)?.toLowerCase(),
    country: textOrNull(input.country),
    state: textOrNull(input.state),
    pinCode: textOrNull(input.pinCode),
    city: textOrNull(input.city),
    address: textOrNull(input.address),
    productsOffered: textOrNull(input.productsOffered),
    additionalNote: textOrNull(input.additionalNote),
    productLink: textOrNull(input.productLink),
    categoryIds,
    moq: textOrNull(input.moq),
    ...(bankDetailsCipher ? { bankDetailsCipher } : {}),
    status: 'active',
    createdBy: actor.id,
    updatedBy: actor.id,
  })
  const vendor = await loadVendor(created._id.toString())

  return {
    data: toVendorRecord(vendor),
    warnings: await warningsFor(vendor),
  }
}

const populateVendorList = (ids: mongoose.Types.ObjectId[]): Promise<PopulatedVendor[]> =>
  Vendor
    .find({ _id: { $in: ids } })
    .populate('categoryIds', 'name')
    .populate('createdBy', 'name')
    .populate('updatedBy', 'name')
    .lean<PopulatedVendor[]>()
    .then((rows) => {
      const byId = new Map(rows.map((row) => [row._id.toString(), row]))
      return ids.flatMap((id) => {
        const row = byId.get(id.toString())
        return row ? [row] : []
      })
    })

const listVendorsByContactPersonFirst = async (
  filter: mongoose.QueryFilter<VendorDocument>,
  skip: number,
  limit: number,
  createdAtDirection: 1 | -1,
): Promise<PopulatedVendor[]> => {
  const page = await Vendor.aggregate<{ _id: mongoose.Types.ObjectId }>([
    { $match: filter },
    {
      $addFields: {
        _contactSort: {
          $cond: [
            {
              $gt: [
                {
                  $strLenCP: {
                    $trim: { input: { $ifNull: ['$contactPerson', ''] } },
                  },
                },
                0,
              ],
            },
            0,
            1,
          ],
        },
      },
    },
    { $sort: { _contactSort: 1, createdAt: createdAtDirection, _id: createdAtDirection } },
    { $skip: skip },
    { $limit: limit },
    { $project: { _id: 1 } },
  ])

  return populateVendorList(page.map((row) => row._id))
}

export const listVendors = async (query: unknown): Promise<VendorList> => {
  const input = listVendorsSchema.parse(query)
  const filter = await vendorFilter(input)
  const direction = input.sortOrder === 'asc' ? 1 : -1
  const skip = (input.page - 1) * input.limit
  const [total, rows] = await Promise.all([
    Vendor.countDocuments(filter),
    input.sortBy === 'contactPersonFirst'
      ? listVendorsByContactPersonFirst(filter, skip, input.limit, direction)
      : Vendor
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
    data: rows.map((row) => toVendorRecord(row)),
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / input.limit),
    },
  }
}

export const getVendor = async (id: string): Promise<VendorRecord> =>
  toVendorRecord(await loadVendor(id), 'state')

export const revealBankDetails = async (id: string): Promise<Pick<VendorRecord, 'bankDetails' | 'bankDetailsState'>> => {
  const vendor = toVendorRecord(await loadVendor(id), 'reveal')

  return {
    bankDetails: vendor.bankDetails ?? null,
    bankDetailsState: vendor.bankDetailsState ?? 'empty',
  }
}

const applyUpdate = (input: UpdateVendorInput, actor: Actor) => {
  const set: Record<string, unknown> = { updatedBy: actor.id }
  const unset: Record<string, 1> = {}

  if (input.companyName !== undefined) {
    set.companyName = input.companyName
  }

  assignClearable(set, unset, 'taxRegistrationNumber', input.taxRegistrationNumber)
  assignClearable(set, unset, 'contactPerson', input.contactPerson)
  assignClearable(set, unset, 'mobileNumber', input.mobileNumber)
  assignClearable(set, unset, 'alternateContactPerson', input.alternateContactPerson)
  assignClearable(set, unset, 'alternateMobileNumber', input.alternateMobileNumber)
  assignClearable(
    set,
    unset,
    'email',
    input.email === undefined || input.email === null ? input.email : input.email.toLowerCase(),
  )
  assignClearable(set, unset, 'country', input.country)
  assignClearable(set, unset, 'state', input.state)
  assignClearable(set, unset, 'pinCode', input.pinCode)
  assignClearable(set, unset, 'city', input.city)
  assignClearable(set, unset, 'address', input.address)
  assignClearable(set, unset, 'productsOffered', input.productsOffered)
  assignClearable(set, unset, 'additionalNote', input.additionalNote)
  assignClearable(set, unset, 'productLink', input.productLink)
  assignClearable(set, unset, 'moq', input.moq)

  const bankDetailsCipher = bankCipherFor(input.bankDetails, actor.role)

  if (bankDetailsCipher) {
    set.bankDetailsCipher = bankDetailsCipher
  } else if (bankDetailsCipher === null) {
    unset.bankDetailsCipher = 1
  }

  return { set, unset }
}

export const updateVendor = async (
  id: string,
  body: unknown,
  actor: Actor,
): Promise<{ data: VendorRecord; warnings: VendorWarnings }> => {
  const input = updateVendorSchema.parse(body)

  if (Object.keys(input).length === 0) {
    throw new AppError('At least one field is required.', 400)
  }

  const current = await loadVendor(id)
  const { set, unset } = applyUpdate(input, actor)

  if (input.categoryIds) {
    set.categoryIds = await resolveCategoryUpdate(
      input.categoryIds,
      current.categoryIds.map((category) => category._id.toString()),
    )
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

export const getVendorFilterOptions = async (query: unknown): Promise<VendorFilterOptions> => {
  const input = filterOptionsSchema.parse(query)
  const shared = {
    status: input.status,
    categoryId: input.categoryId,
  }
  const located = {
    ...shared,
    country: input.country,
    state: input.state,
  }
  const [countries, states, cities, categoryIds] = await Promise.all([
    Vendor.distinct('country', await vendorFilter(shared)),
    Vendor.distinct('state', await vendorFilter({ ...shared, country: input.country })),
    Vendor.distinct('city', await vendorFilter(located)),
    Vendor.distinct(
      'categoryIds',
      await vendorFilter({ status: input.status, country: input.country, state: input.state }),
    ),
  ])
  const categories = await Category.find({ _id: { $in: categoryIds } }).select('name').sort({ name: 1 })

  return {
    countries: sortedValues(countries),
    states: sortedValues(states),
    cities: sortedValues(cities),
    categories: categories.map((category) => ({
      id: category._id.toString(),
      name: category.name,
    })),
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
