import { apiRequest } from '@/services/api'
import type { DirectoryEntry, DirectoryPage, DirectoryRole, DirectoryStatus } from '@/types/directory'

export function emailStatus(): Promise<{ success: true; data: { configured: boolean } }> {
  return apiRequest('/auth/email-status', { retry: false })
}

export function listEmployees(query: {
  search?: string
  role?: DirectoryRole | ''
  status?: DirectoryStatus | ''
  page?: number
}): Promise<DirectoryPage> {
  const params = new URLSearchParams()

  if (query.search) {
    params.set('search', query.search)
  }

  if (query.role) {
    params.set('role', query.role)
  }

  if (query.status) {
    params.set('status', query.status)
  }

  if (query.page) {
    params.set('page', String(query.page))
  }

  const suffix = params.size > 0 ? `?${params.toString()}` : ''
  return apiRequest<DirectoryPage>(`/users${suffix}`)
}

export function inviteEmployee(input: {
  name: string
  email: string
  role: DirectoryRole
}): Promise<{ success: boolean; message: string; data: DirectoryEntry }> {
  return apiRequest('/users/invite', { method: 'POST', body: input, retry: false })
}

export function resendInvitation(
  id: string,
): Promise<{ success: boolean; message: string; data: DirectoryEntry }> {
  return apiRequest(`/users/invitations/${id}/resend`, { method: 'POST', retry: false })
}

export function revokeInvitation(
  id: string,
): Promise<{ success: true; message: string; data: DirectoryEntry }> {
  return apiRequest(`/users/invitations/${id}/revoke`, { method: 'POST', retry: false })
}

export function updateEmployee(
  id: string,
  input: { name?: string; role?: DirectoryRole },
): Promise<{ success: true; message: string; data: DirectoryEntry }> {
  return apiRequest(`/users/${id}`, { method: 'PATCH', body: input, retry: false })
}

export function updateEmployeeStatus(
  id: string,
  isActive: boolean,
): Promise<{ success: true; message: string; data: DirectoryEntry }> {
  return apiRequest(`/users/${id}/status`, { method: 'PATCH', body: { isActive }, retry: false })
}

export function validateInvitation(token: string): Promise<{
  success: true
  data: { name: string; email: string; expiresAt: string }
}> {
  return apiRequest(`/auth/invitations/validate?token=${encodeURIComponent(token)}`, {
    retry: false,
  })
}

export function acceptInvitation(input: {
  token: string
  password: string
  confirmPassword: string
}): Promise<{ success: true; message: string }> {
  return apiRequest('/auth/invitations/accept', { method: 'POST', body: input, retry: false })
}

export function requestPasswordReset(email: string): Promise<{ success: boolean; message: string }> {
  return apiRequest('/auth/forgot-password', { method: 'POST', body: { email }, retry: false })
}

export function resetPassword(input: {
  token: string
  password: string
}): Promise<{ success: true; message: string }> {
  return apiRequest('/auth/reset-password', { method: 'POST', body: input, retry: false })
}
