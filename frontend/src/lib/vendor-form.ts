import type { ApiError } from '@/services/api'
import type { Vendor, VendorWrite } from '@/types/vendor'

export type VendorFormValues = {
  companyName: string
  taxRegistrationNumber: string
  categoryIds: string[]
  productsOffered: string
  productLink: string
  moq: string
  contactPerson: string
  mobileNumber: string
  whatsappNumber: string
  whatsappSame: boolean
  email: string
  alternateContactPerson: string
  alternateMobileNumber: string
  country: string
  state: string
  city: string
  address: string
  groupName: string
  groupLink: string
  bankDetails: string
}

export const emptyVendorForm = (): VendorFormValues => ({
  companyName: '',
  taxRegistrationNumber: '',
  categoryIds: [],
  productsOffered: '',
  productLink: '',
  moq: '',
  contactPerson: '',
  mobileNumber: '',
  whatsappNumber: '',
  whatsappSame: false,
  email: '',
  alternateContactPerson: '',
  alternateMobileNumber: '',
  country: '',
  state: '',
  city: '',
  address: '',
  groupName: '',
  groupLink: '',
  bankDetails: '',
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

const phoneListSeparator = /\s*(?:,|;|\/|&|\n|\bor\b|\band\b)\s*/i

export const isPhoneList = (value: string, maxLength: number): boolean => {
  const trimmed = value.trim()
  const parts = trimmed.split(phoneListSeparator).map((part) => part.trim()).filter(Boolean)
  return trimmed.length > 0 && trimmed.length <= maxLength && parts.length <= 6 && parts.every(isInternationalPhone)
}

export const isSafeHttpUrl = (value: string, maxLength: number): boolean => {
  const trimmed = value.trim()

  if (trimmed.length === 0 || trimmed.length > maxLength) {
    return false
  }

  try {
    const url = new URL(trimmed)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0
  } catch {
    return false
  }
}

export const phoneDigits = (value: string): string => value.replace(/\D/g, '')

export function valuesFromVendor(vendor: Vendor): VendorFormValues {
  const whatsappSame =
    vendor.whatsappNumber !== null && vendor.whatsappNumber === vendor.mobileNumber

  return {
    companyName: vendor.companyName,
    taxRegistrationNumber: vendor.taxRegistrationNumber ?? '',
    categoryIds: vendor.categories.map((category) => category.id),
    productsOffered: vendor.productsOffered ?? '',
    productLink: vendor.productLink ?? '',
    moq: vendor.moq ?? '',
    contactPerson: vendor.contactPerson ?? '',
    mobileNumber: vendor.mobileNumber ?? '',
    whatsappNumber: whatsappSame ? '' : (vendor.whatsappNumber ?? ''),
    whatsappSame,
    email: vendor.email ?? '',
    alternateContactPerson: vendor.alternateContactPerson ?? '',
    alternateMobileNumber: vendor.alternateMobileNumber ?? '',
    country: vendor.country ?? '',
    state: vendor.state ?? '',
    city: vendor.city ?? '',
    address: vendor.address ?? '',
    groupName: vendor.groupName ?? '',
    groupLink: vendor.groupLink ?? '',
    bankDetails: vendor.bankDetails ?? '',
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

  if (values.productsOffered.trim().length > 2000) {
    errors.productsOffered = 'Use 2000 characters or fewer.'
  }

  if (values.productLink.trim() && !isSafeHttpUrl(values.productLink, 2048)) {
    errors.productLink = 'Enter an http or https link.'
  }

  if (values.contactPerson.trim().length > 200) {
    errors.contactPerson = 'Use 200 characters or fewer.'
  }

  if (values.taxRegistrationNumber.trim().length > 100) {
    errors.taxRegistrationNumber = 'Use 100 characters or fewer.'
  } else if (values.taxRegistrationNumber.trim() && !/\p{L}|\p{N}/u.test(values.taxRegistrationNumber)) {
    errors.taxRegistrationNumber = 'Enter the tax registration number.'
  }

  if (mobileNumber && !isPhoneList(mobileNumber, 200)) {
    errors.mobileNumber = 'Enter one or more international phone numbers, separated by commas.'
  }

  if (whatsappNumber && !isPhoneList(whatsappNumber, 200)) {
    errors.whatsappNumber = 'Enter one or more international phone numbers, separated by commas.'
  }

  if (values.alternateContactPerson.trim().length > 150) {
    errors.alternateContactPerson = 'Use 150 characters or fewer.'
  }

  if (values.alternateMobileNumber.trim() && !isPhoneList(values.alternateMobileNumber, 50)) {
    errors.alternateMobileNumber = 'Enter an international phone number.'
  }

  if (email && !emailPattern.test(email)) {
    errors.email = 'Enter a valid email address.'
  }

  if (values.country.trim().length > 100) {
    errors.country = 'Use 100 characters or fewer.'
  }

  if (values.groupName.trim().length > 200) {
    errors.groupName = 'Use 200 characters or fewer.'
  }

  if (values.groupLink.trim() && !isSafeHttpUrl(values.groupLink, 2048)) {
    errors.groupLink = 'Enter an http or https link.'
  }

  if (values.bankDetails.trim().length > 2000) {
    errors.bankDetails = 'Use 2000 characters or fewer.'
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

export function createVendorPayload(values: VendorFormValues, includeBankDetails: boolean): VendorWrite {
  return {
    companyName: values.companyName.trim(),
    categoryIds: values.categoryIds,
    taxRegistrationNumber: textOrUndefined(values.taxRegistrationNumber),
    contactPerson: textOrUndefined(values.contactPerson),
    mobileNumber: textOrUndefined(values.mobileNumber),
    whatsappNumber: textOrUndefined(whatsappValue(values)),
    email: textOrUndefined(values.email),
    alternateContactPerson: textOrUndefined(values.alternateContactPerson),
    alternateMobileNumber: textOrUndefined(values.alternateMobileNumber),
    country: textOrUndefined(values.country),
    state: textOrUndefined(values.state),
    city: textOrUndefined(values.city),
    address: textOrUndefined(values.address),
    productsOffered: textOrUndefined(values.productsOffered),
    productLink: textOrUndefined(values.productLink),
    moq: textOrUndefined(values.moq),
    groupName: textOrUndefined(values.groupName),
    groupLink: textOrUndefined(values.groupLink),
    ...(includeBankDetails ? { bankDetails: textOrUndefined(values.bankDetails) } : {}),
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
  key: keyof Omit<VendorWrite, 'companyName' | 'categoryIds'>,
  current: string | null | undefined,
  next: string,
) => {
  const value = next.trim()

  if (value === (current ?? '')) {
    return
  }

  body[key] = value.length === 0 ? null : value
}

export function updateVendorPayload(
  vendor: Vendor,
  values: VendorFormValues,
  includeBankDetails: boolean,
): VendorWrite {
  const body: VendorWrite = {}
  const companyName = values.companyName.trim()

  if (companyName !== vendor.companyName) {
    body.companyName = companyName
  }

  if (!sameIds(values.categoryIds, vendor.categories.map((category) => category.id))) {
    body.categoryIds = values.categoryIds
  }

  assignOptional(body, 'taxRegistrationNumber', vendor.taxRegistrationNumber, values.taxRegistrationNumber)
  assignOptional(body, 'contactPerson', vendor.contactPerson, values.contactPerson)
  assignOptional(body, 'mobileNumber', vendor.mobileNumber, values.mobileNumber)
  assignOptional(body, 'whatsappNumber', vendor.whatsappNumber, whatsappValue(values))
  assignOptional(body, 'email', vendor.email, values.email)
  assignOptional(body, 'alternateContactPerson', vendor.alternateContactPerson, values.alternateContactPerson)
  assignOptional(body, 'alternateMobileNumber', vendor.alternateMobileNumber, values.alternateMobileNumber)
  assignOptional(body, 'country', vendor.country, values.country)
  assignOptional(body, 'state', vendor.state, values.state)
  assignOptional(body, 'city', vendor.city, values.city)
  assignOptional(body, 'address', vendor.address, values.address)
  assignOptional(body, 'productsOffered', vendor.productsOffered, values.productsOffered)
  assignOptional(body, 'productLink', vendor.productLink, values.productLink)
  assignOptional(body, 'moq', vendor.moq, values.moq)
  assignOptional(body, 'groupName', vendor.groupName, values.groupName)
  assignOptional(body, 'groupLink', vendor.groupLink, values.groupLink)

  if (includeBankDetails && vendor.bankDetailsState !== 'locked') {
    assignOptional(body, 'bankDetails', vendor.bankDetails, values.bankDetails)
  }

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
