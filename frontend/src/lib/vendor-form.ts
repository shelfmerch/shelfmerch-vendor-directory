import type { ApiError } from '@/services/api'
import type { Vendor, VendorWrite } from '@/types/vendor'

export const validPinCode = /^[1-9]\d{5}$/

export type BankDetailFields = {
  accountHolderName: string
  bankName: string
  accountNumber: string
  confirmAccountNumber: string
  ifscCode: string
}

export type VendorFormValues = {
  companyName: string
  taxRegistrationNumber: string
  categoryIds: string[]
  productsOffered: string
  additionalNote: string
  productLink: string
  moq: string
  contactPerson: string
  mobileNumber: string
  alternateContactPerson: string
  alternateMobileNumber: string
  email: string
  country: string
  state: string
  pinCode: string
  city: string
  address: string
  accountHolderName: string
  bankName: string
  accountNumber: string
  confirmAccountNumber: string
  ifscCode: string
}

export const emptyBankDetails = (): BankDetailFields => ({
  accountHolderName: '',
  bankName: '',
  accountNumber: '',
  confirmAccountNumber: '',
  ifscCode: '',
})

export const emptyVendorForm = (): VendorFormValues => ({
  companyName: '',
  taxRegistrationNumber: '',
  categoryIds: [],
  productsOffered: '',
  additionalNote: '',
  productLink: '',
  moq: '',
  contactPerson: '',
  mobileNumber: '',
  alternateContactPerson: '',
  alternateMobileNumber: '',
  email: '',
  country: '',
  state: '',
  pinCode: '',
  city: '',
  address: '',
  ...emptyBankDetails(),
})

const bankFieldLabels = {
  accountHolderName: 'Account Holder Name',
  bankName: 'Bank Name',
  accountNumber: 'Account Number',
  ifscCode: 'IFSC Code',
} as const

const bankLabelPattern =
  /^(Account Holder Name|Bank Name|Account Number|Confirm Account Number|IFSC Code)\s*:\s*(.*)$/i

const ifscPattern = /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/

export function parseBankDetails(text: string | null | undefined): BankDetailFields & { structured: boolean } {
  const empty = { ...emptyBankDetails(), structured: false }
  const trimmed = text?.trim() ?? ''
  if (!trimmed) return empty

  const lines = trimmed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length === 0) return empty

  const parsed: BankDetailFields = emptyBankDetails()
  let matched = 0

  for (const line of lines) {
    const match = line.match(bankLabelPattern)
    if (!match) continue
    matched += 1
    const label = match[1].toLowerCase()
    const value = match[2].trim()
    if (label === 'account holder name') parsed.accountHolderName = value
    else if (label === 'bank name') parsed.bankName = value
    else if (label === 'account number') parsed.accountNumber = value
    else if (label === 'confirm account number') parsed.confirmAccountNumber = value
    else if (label === 'ifsc code') parsed.ifscCode = value.toUpperCase()
  }

  if (matched === 0) {
    return { ...emptyBankDetails(), accountHolderName: trimmed, structured: false }
  }

  if (!parsed.confirmAccountNumber) {
    parsed.confirmAccountNumber = parsed.accountNumber
  }

  return { ...parsed, structured: true }
}

export function formatBankDetails(
  values: Pick<BankDetailFields, 'accountHolderName' | 'bankName' | 'accountNumber' | 'ifscCode'>,
): string {
  const lines: string[] = []
  const accountHolderName = values.accountHolderName.trim()
  const bankName = values.bankName.trim()
  const accountNumber = values.accountNumber.trim()
  const ifscCode = values.ifscCode.trim().toUpperCase()

  if (accountHolderName) lines.push(`${bankFieldLabels.accountHolderName} : ${accountHolderName}`)
  if (bankName) lines.push(`${bankFieldLabels.bankName} : ${bankName}`)
  if (accountNumber) lines.push(`${bankFieldLabels.accountNumber}: ${accountNumber}`)
  if (ifscCode) lines.push(`${bankFieldLabels.ifscCode}: ${ifscCode}`)

  return lines.join('\n')
}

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

export function valuesFromVendor(vendor: Vendor): VendorFormValues {
  const bank = parseBankDetails(vendor.bankDetails)
  return {
    companyName: vendor.companyName,
    taxRegistrationNumber: vendor.taxRegistrationNumber ?? '',
    categoryIds: vendor.categories.map((category) => category.id),
    productsOffered: vendor.productsOffered ?? '',
    additionalNote: vendor.additionalNote ?? '',
    productLink: vendor.productLink ?? '',
    moq: vendor.moq ?? '',
    contactPerson: vendor.contactPerson ?? '',
    mobileNumber: vendor.mobileNumber ?? '',
    alternateContactPerson: vendor.alternateContactPerson ?? '',
    alternateMobileNumber: vendor.alternateMobileNumber ?? '',
    email: vendor.email ?? '',
    country: vendor.country ?? '',
    state: vendor.state ?? '',
    pinCode: vendor.pinCode ?? '',
    city: vendor.city ?? '',
    address: vendor.address ?? '',
    accountHolderName: bank.accountHolderName,
    bankName: bank.bankName,
    accountNumber: bank.accountNumber,
    confirmAccountNumber: bank.confirmAccountNumber,
    ifscCode: bank.ifscCode,
  }
}

export function validateVendorForm(values: VendorFormValues): Record<string, string> {
  const errors: Record<string, string> = {}
  const companyName = values.companyName.trim()
  const mobileNumber = values.mobileNumber.trim()
  const alternateMobileNumber = values.alternateMobileNumber.trim()
  const email = values.email.trim()

  if (!companyName) {
    errors.companyName = 'Enter the supplier name.'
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

  if (values.additionalNote.trim().length > 2000) {
    errors.additionalNote = 'Use 2000 characters or fewer.'
  }

  if (values.productLink.trim() && !isSafeHttpUrl(values.productLink, 2048)) {
    errors.productLink = 'Enter an http or https link.'
  }

  if (values.contactPerson.trim().length > 200) {
    errors.contactPerson = 'Use 200 characters or fewer.'
  }

  if (values.alternateContactPerson.trim().length > 150) {
    errors.alternateContactPerson = 'Use 150 characters or fewer.'
  }

  if (values.taxRegistrationNumber.trim().length > 100) {
    errors.taxRegistrationNumber = 'Use 100 characters or fewer.'
  } else if (values.taxRegistrationNumber.trim() && !/\p{L}|\p{N}/u.test(values.taxRegistrationNumber)) {
    errors.taxRegistrationNumber = 'Enter the tax registration number.'
  }

  if (mobileNumber && !isPhoneList(mobileNumber, 200)) {
    errors.mobileNumber = 'Enter one or more international phone numbers, separated by commas.'
  }

  if (alternateMobileNumber && !isPhoneList(alternateMobileNumber, 200)) {
    errors.alternateMobileNumber = 'Enter one or more international phone numbers, separated by commas.'
  }

  if (email && !emailPattern.test(email)) {
    errors.email = 'Enter a valid email address.'
  }

  if (values.country.trim().length > 100) {
    errors.country = 'Use 100 characters or fewer.'
  }

  if (values.accountHolderName.trim().length > 200) {
    errors.accountHolderName = 'Use 200 characters or fewer.'
  }

  if (values.bankName.trim().length > 200) {
    errors.bankName = 'Use 200 characters or fewer.'
  }

  if (values.accountNumber.trim().length > 50) {
    errors.accountNumber = 'Use 50 characters or fewer.'
  }

  const ifscCode = values.ifscCode.trim()
  if (ifscCode && !ifscPattern.test(ifscCode)) {
    errors.ifscCode = 'Enter a valid 11-character IFSC code.'
  }

  const accountNumber = values.accountNumber.trim()
  const confirmAccountNumber = values.confirmAccountNumber.trim()
  if (accountNumber || confirmAccountNumber) {
    if (accountNumber !== confirmAccountNumber) {
      errors.confirmAccountNumber = 'Account numbers do not match.'
    }
  }

  const composedBank = formatBankDetails(values)
  if (composedBank.length > 2000) {
    errors.accountHolderName = 'Bank details must be 2000 characters or fewer.'
  }

  if (values.state.trim().length > 100) {
    errors.state = 'Use 100 characters or fewer.'
  }

  if (values.pinCode && !validPinCode.test(values.pinCode)) {
    errors.pinCode = 'Enter a valid 6-digit Indian PIN code.'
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
    alternateContactPerson: textOrUndefined(values.alternateContactPerson),
    alternateMobileNumber: textOrUndefined(values.alternateMobileNumber),
    email: textOrUndefined(values.email),
    country: textOrUndefined(values.country),
    state: textOrUndefined(values.state),
    pinCode: textOrUndefined(values.pinCode),
    city: textOrUndefined(values.city),
    address: textOrUndefined(values.address),
    productsOffered: textOrUndefined(values.productsOffered),
    additionalNote: textOrUndefined(values.additionalNote),
    productLink: textOrUndefined(values.productLink),
    moq: textOrUndefined(values.moq),
    ...(includeBankDetails ? { bankDetails: textOrUndefined(formatBankDetails(values)) } : {}),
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
  assignOptional(body, 'alternateContactPerson', vendor.alternateContactPerson, values.alternateContactPerson)
  assignOptional(body, 'alternateMobileNumber', vendor.alternateMobileNumber, values.alternateMobileNumber)
  assignOptional(body, 'email', vendor.email, values.email)
  assignOptional(body, 'country', vendor.country, values.country)
  assignOptional(body, 'state', vendor.state, values.state)
  assignOptional(body, 'pinCode', vendor.pinCode, values.pinCode)
  assignOptional(body, 'city', vendor.city, values.city)
  assignOptional(body, 'address', vendor.address, values.address)
  assignOptional(body, 'productsOffered', vendor.productsOffered, values.productsOffered)
  assignOptional(body, 'additionalNote', vendor.additionalNote, values.additionalNote)
  assignOptional(body, 'productLink', vendor.productLink, values.productLink)
  assignOptional(body, 'moq', vendor.moq, values.moq)

  if (includeBankDetails && vendor.bankDetailsState !== 'locked') {
    assignOptional(body, 'bankDetails', vendor.bankDetails, formatBankDetails(values))
  }

  return body
}

export function applyServerFieldErrors(error: ApiError): Record<string, string> {
  const fields: Record<string, string> = {}

  for (const detail of error.details) {
    let key = detail.path.split('.')[0] || detail.path
    if (key === 'bankDetails') key = 'accountHolderName'

    if (!fields[key]) {
      fields[key] = detail.message
    }
  }

  return fields
}
