import type { ApiError } from '@/services/api'
import type { Vendor, VendorWrite } from '@/types/vendor'

export type VendorFormValues = {
  companyName: string
  categoryIds: string[]
  moq: string
  contactPerson: string
  mobileNumber: string
  whatsappNumber: string
  whatsappSame: boolean
  email: string
  country: string
  state: string
  city: string
  address: string
}

export const emptyVendorForm = (): VendorFormValues => ({
  companyName: '',
  categoryIds: [],
  moq: '',
  contactPerson: '',
  mobileNumber: '',
  whatsappNumber: '',
  whatsappSame: false,
  email: '',
  country: '',
  state: '',
  city: '',
  address: '',
})

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const isInternationalPhone = (value: string): boolean => {
  const trimmed = value.trim()

  if (!/^\+?[0-9\s().-]+$/.test(trimmed)) {
    return false
  }

  const digits = trimmed.replace(/\D/g, '')
  return digits.length >= 7 && digits.length <= 15
}

export const phoneDigits = (value: string): string => value.replace(/\D/g, '')

export function valuesFromVendor(vendor: Vendor): VendorFormValues {
  const whatsappSame =
    vendor.whatsappNumber !== null && vendor.whatsappNumber === vendor.mobileNumber

  return {
    companyName: vendor.companyName,
    categoryIds: vendor.categories.map((category) => category.id),
    moq: vendor.moq ?? '',
    contactPerson: vendor.contactPerson ?? '',
    mobileNumber: vendor.mobileNumber,
    whatsappNumber: whatsappSame ? '' : (vendor.whatsappNumber ?? ''),
    whatsappSame,
    email: vendor.email ?? '',
    country: vendor.country,
    state: vendor.state ?? '',
    city: vendor.city ?? '',
    address: vendor.address ?? '',
  }
}

const whatsappValue = (values: VendorFormValues): string =>
  values.whatsappSame ? values.mobileNumber.trim() : values.whatsappNumber.trim()

export function validateVendorForm(values: VendorFormValues): Record<string, string> {
  const errors: Record<string, string> = {}
  const companyName = values.companyName.trim()
  const mobileNumber = values.mobileNumber.trim()
  const whatsappNumber = whatsappValue(values)
  const email = values.email.trim()

  if (!companyName) {
    errors.companyName = 'Enter the vendor name.'
  } else if (companyName.length > 200) {
    errors.companyName = 'Use 200 characters or fewer.'
  }

  if (values.categoryIds.length === 0) {
    errors.categoryIds = 'Select at least one category.'
  }

  if (values.moq.trim().length > 200) {
    errors.moq = 'Use 200 characters or fewer.'
  }

  if (values.contactPerson.trim().length > 200) {
    errors.contactPerson = 'Use 200 characters or fewer.'
  }

  if (!mobileNumber) {
    errors.mobileNumber = 'Enter a mobile number.'
  } else if (!isInternationalPhone(mobileNumber)) {
    errors.mobileNumber = 'Enter a valid international phone number.'
  }

  if (whatsappNumber && !isInternationalPhone(whatsappNumber)) {
    errors.whatsappNumber = 'Enter a valid international phone number.'
  }

  if (email && !emailPattern.test(email)) {
    errors.email = 'Enter a valid email address.'
  }

  if (!values.country.trim()) {
    errors.country = 'Select a country.'
  } else if (values.country.trim().length > 100) {
    errors.country = 'Use 100 characters or fewer.'
  }

  if (values.state.trim().length > 100) {
    errors.state = 'Use 100 characters or fewer.'
  }

  if (values.city.trim().length > 100) {
    errors.city = 'Use 100 characters or fewer.'
  }

  if (values.address.trim().length > 500) {
    errors.address = 'Use 500 characters or fewer.'
  }

  return errors
}

const textOrUndefined = (value: string): string | undefined => {
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function createVendorPayload(values: VendorFormValues): VendorWrite {
  return {
    companyName: values.companyName.trim(),
    categoryIds: values.categoryIds,
    mobileNumber: values.mobileNumber.trim(),
    country: values.country.trim(),
    contactPerson: textOrUndefined(values.contactPerson),
    whatsappNumber: textOrUndefined(whatsappValue(values)),
    email: textOrUndefined(values.email),
    state: textOrUndefined(values.state),
    city: textOrUndefined(values.city),
    address: textOrUndefined(values.address),
    moq: textOrUndefined(values.moq),
  }
}

const sameIds = (left: string[], right: string[]): boolean => {
  if (left.length !== right.length) {
    return false
  }

  const values = new Set(right)
  return left.every((id) => values.has(id))
}

const assignOptional = (
  body: VendorWrite,
  key: keyof Pick<
    VendorWrite,
    'contactPerson' | 'whatsappNumber' | 'email' | 'state' | 'city' | 'address' | 'moq'
  >,
  current: string | null,
  next: string,
) => {
  const value = next.trim()

  if (value === (current ?? '')) {
    return
  }

  body[key] = value.length === 0 ? null : value
}

export function updateVendorPayload(vendor: Vendor, values: VendorFormValues): VendorWrite {
  const body: VendorWrite = {}
  const companyName = values.companyName.trim()
  const mobileNumber = values.mobileNumber.trim()
  const country = values.country.trim()

  if (companyName !== vendor.companyName) {
    body.companyName = companyName
  }

  if (mobileNumber !== vendor.mobileNumber) {
    body.mobileNumber = mobileNumber
  }

  if (country !== vendor.country) {
    body.country = country
  }

  if (!sameIds(values.categoryIds, vendor.categories.map((category) => category.id))) {
    body.categoryIds = values.categoryIds
  }

  assignOptional(body, 'contactPerson', vendor.contactPerson, values.contactPerson)
  assignOptional(body, 'whatsappNumber', vendor.whatsappNumber, whatsappValue(values))
  assignOptional(body, 'email', vendor.email, values.email)
  assignOptional(body, 'state', vendor.state, values.state)
  assignOptional(body, 'city', vendor.city, values.city)
  assignOptional(body, 'address', vendor.address, values.address)
  assignOptional(body, 'moq', vendor.moq, values.moq)
  return body
}

export function applyServerFieldErrors(error: ApiError): Record<string, string> {
  const fields: Record<string, string> = {}

  for (const detail of error.details) {
    const key = detail.path.split('.')[0] || detail.path

    if (!fields[key]) {
      fields[key] = detail.message
    }
  }

  return fields
}
