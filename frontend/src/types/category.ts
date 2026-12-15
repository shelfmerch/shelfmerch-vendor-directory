export type CategoryStatusFilter = 'all' | 'active' | 'inactive'

export type AdminCategory = {
  id: string
  name: string
  isActive: boolean
  vendorCount: number
  createdAt: string
  updatedAt: string
}

export type AdminCategoryList = {
  success: true
  data: AdminCategory[]
}

export type AdminCategoryResponse = {
  success: true
  message: string
  data: AdminCategory
}
