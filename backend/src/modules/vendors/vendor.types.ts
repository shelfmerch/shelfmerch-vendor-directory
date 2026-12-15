export type VendorStatus = 'active' | 'inactive'

export type VendorCategory = {
  id: string
  name: string
}

export type VendorActor = {
  id: string
  name: string
}

export type BankDetailsState = 'empty' | 'available' | 'locked'

export type VendorRecord = {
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
  createdBy: VendorActor | null
  updatedBy: VendorActor | null
  createdAt: string
  updatedAt: string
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

export type VendorList = {
  data: VendorRecord[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export type VendorFilterOptions = {
  countries: string[]
  states: string[]
  cities: string[]
  categories: VendorCategory[]
}
