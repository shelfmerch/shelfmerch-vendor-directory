export type VendorStatus = 'active' | 'inactive'

export type VendorCategory = {
  id: string
  name: string
  isActive?: boolean
}

export type VendorActor = {
  id: string
  name: string
} | null

export type BankDetailsState = 'empty' | 'available' | 'locked'

export type Vendor = {
  id: string
  companyName: string
  taxRegistrationNumber: string | null
  contactPerson: string | null
  mobileNumber: string | null
  whatsappNumber: string | null
  email: string | null
  alternateContactPerson: string | null
  alternateMobileNumber: string | null
  country: string | null
  state: string | null
  city: string | null
  address: string | null
  categories: VendorCategory[]
  productsOffered: string | null
  productLink: string | null
  moq: string | null
  groupName: string | null
  groupLink: string | null
  bankDetails?: string | null
  bankDetailsState?: BankDetailsState
  status: VendorStatus
  createdBy: VendorActor
  updatedBy: VendorActor
  createdAt: string
  updatedAt: string
}

export type VendorPagination = {
  page: number
  limit: number
  total: number
  totalPages: number
}

export type VendorList = {
  success: true
  data: Vendor[]
  pagination: VendorPagination
}

export type VendorResponse = {
  success: true
  message?: string
  data: Vendor
  warnings?: VendorWarnings
}

export type DuplicateMatch = 'companyName' | 'mobileNumber' | 'email'

export type DuplicateWarning = {
  id: string
  companyName: string
  matchedOn: DuplicateMatch[]
}

export type VendorWarnings = {
  duplicates: DuplicateWarning[]
}

export type VendorSortBy = 'companyName' | 'country' | 'createdAt' | 'updatedAt'
export type VendorSortOrder = 'asc' | 'desc'

export type VendorListQuery = {
  page?: number
  limit?: number
  status?: VendorStatus | ''
  search?: string
  categoryId?: string[]
  country?: string
  state?: string
  city?: string
  sortBy?: VendorSortBy
  sortOrder?: VendorSortOrder
}

export type VendorFilterOptions = {
  countries: string[]
  states: string[]
  cities: string[]
  categories: VendorCategory[]
}

export type VendorWrite = {
  companyName?: string
  taxRegistrationNumber?: string | null
  contactPerson?: string | null
  mobileNumber?: string | null
  whatsappNumber?: string | null
  email?: string | null
  alternateContactPerson?: string | null
  alternateMobileNumber?: string | null
  country?: string | null
  state?: string | null
  city?: string | null
  address?: string | null
  productsOffered?: string | null
  productLink?: string | null
  categoryIds?: string[]
  moq?: string | null
  groupName?: string | null
  groupLink?: string | null
  bankDetails?: string | null
}
