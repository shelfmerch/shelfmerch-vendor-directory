import { apiRequest } from '@/services/api'
import type {
  AdminCategoryList,
  AdminCategoryResponse,
  CategoryBrowse,
  CategoryStatusFilter,
} from '@/types/category'

export function listCategoryDirectory(
  search: string | undefined,
  signal?: AbortSignal,
): Promise<{ success: true; data: CategoryBrowse[] }> {
  const params = new URLSearchParams()
  params.set('counts', 'true')
  const trimmed = search?.trim()

  if (trimmed) {
    params.set('search', trimmed.slice(0, 80))
  }

  return apiRequest(`/categories?${params.toString()}`, { signal })
}

export function listAdminCategories(
  query: { status: CategoryStatusFilter; search?: string },
  signal?: AbortSignal,
): Promise<AdminCategoryList> {
  const params = new URLSearchParams()
  params.set('status', query.status)
  const search = query.search?.trim()

  if (search) {
    params.set('search', search.slice(0, 80))
  }

  return apiRequest(`/categories?${params.toString()}`, { signal })
}

export function createCategory(name: string): Promise<AdminCategoryResponse> {
  return apiRequest('/categories', { method: 'POST', body: { name } })
}

export function renameCategory(id: string, name: string): Promise<AdminCategoryResponse> {
  return apiRequest(`/categories/${id}`, { method: 'PATCH', body: { name } })
}

export function updateCategoryStatus(id: string, isActive: boolean): Promise<AdminCategoryResponse> {
  return apiRequest(`/categories/${id}/status`, { method: 'PATCH', body: { isActive } })
}
