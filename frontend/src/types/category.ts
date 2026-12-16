export type CategoryStatusFilter = 'all' | 'active' | 'inactive'

export type CategoryBrowse = {
  id: string
  name: string
  isActive: boolean
  vendorCount: number
}

export type AdminCategory = CategoryBrowse & {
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
