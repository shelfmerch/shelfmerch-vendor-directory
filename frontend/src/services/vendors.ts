import { apiRequest } from '@/services/api'
import type {
  BankDetailsState,
  VendorFilterOptions,
  VendorList,
  VendorListQuery,
  VendorResponse,
  VendorStatus,
  VendorWrite,
} from '@/types/vendor'

const setText = (params: URLSearchParams, key: string, value: string | undefined) => {
  const trimmed = value?.trim()

  if (trimmed) {
    params.set(key, trimmed)
  }
}

export function lookupPinCode(pinCode: string, signal: AbortSignal) {
  return apiRequest<{ success: true; data: { district: string; state: string } | null }>(
    `/vendors/pincode/${pinCode}`,
    { signal },
  )
}

export function vendorQueryString(query: VendorListQuery): string {
  const params = new URLSearchParams()
  params.set('page', String(query.page && query.page > 0 ? query.page : 1))
  params.set('limit', String(query.limit && query.limit > 0 ? query.limit : 20))
  setText(params, 'status', query.status || undefined)
  setText(params, 'search', query.search)
  setText(params, 'country', query.country)
  setText(params, 'state', query.state)
  setText(params, 'city', query.city)

  if (query.categoryId && query.categoryId.length > 0) {
    params.set('categoryId', query.categoryId.join(','))
  }

  if (query.sortBy) {
    params.set('sortBy', query.sortBy)
  }

  if (query.sortOrder) {
    params.set('sortOrder', query.sortOrder)
  }

  return params.toString()
}

export function listVendors(query: VendorListQuery, signal?: AbortSignal): Promise<VendorList> {
  return apiRequest<VendorList>(`/vendors?${vendorQueryString(query)}`, { signal })
}

export function getVendor(id: string, signal?: AbortSignal): Promise<VendorResponse> {
  return apiRequest<VendorResponse>(`/vendors/${id}`, { signal })
}

export function revealBankDetails(
  id: string,
  signal?: AbortSignal,
): Promise<{ success: true; data: { bankDetails: string | null; bankDetailsState: BankDetailsState } }> {
  return apiRequest(`/vendors/${id}/bank-details`, { signal })
}

export function createVendor(body: VendorWrite): Promise<VendorResponse> {
  return apiRequest<VendorResponse>('/vendors', { method: 'POST', body })
}

export function updateVendor(id: string, body: VendorWrite): Promise<VendorResponse> {
  return apiRequest<VendorResponse>(`/vendors/${id}`, { method: 'PATCH', body })
}

export function updateVendorStatus(id: string, status: VendorStatus): Promise<VendorResponse> {
  return apiRequest<VendorResponse>(`/vendors/${id}/status`, { method: 'PATCH', body: { status } })
}

export function listCategories(signal?: AbortSignal): Promise<{
  success: true
  data: Array<{ id: string; name: string; isActive?: boolean }>
}> {
  return apiRequest('/categories', { signal })
}

export function vendorFilterOptions(
  query: Pick<VendorListQuery, 'status' | 'categoryId' | 'country' | 'state'>,
  signal?: AbortSignal,
): Promise<{ success: true; data: VendorFilterOptions }> {
  const params = new URLSearchParams()
  setText(params, 'status', query.status || undefined)
  setText(params, 'country', query.country)
  setText(params, 'state', query.state)

  if (query.categoryId && query.categoryId.length > 0) {
    params.set('categoryId', query.categoryId.join(','))
  }

  const suffix = params.size > 0 ? `?${params.toString()}` : ''
  return apiRequest(`/vendors/filter-options${suffix}`, { signal })
}
