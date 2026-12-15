export type VendorStatus = 'active' | 'inactive'

export type VendorCategory = {
  id: string
  name: string
}

export type VendorActor = {
  id: string
  name: string
}

export type VendorRecord = {
  id: string
  companyName: string
  contactPerson: string | null
  mobileNumber: string
  whatsappNumber: string | null
  email: string | null
  country: string
  state: string | null
  city: string | null
  address: string | null
  categories: VendorCategory[]
  moq: string | null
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
