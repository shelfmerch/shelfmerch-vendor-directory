import type { UserRole } from '../users/user.model.js'

export const permissions = {
  'vendors.read': ['admin', 'employee'],
  'vendors.write': ['admin'],
  'vendors.bank.read': ['admin', 'employee'],
  'documents.upload': ['admin'],
  'documents.read': ['admin', 'employee'],
  'documents.delete': ['admin'],
  'vendors.status': ['admin'],
  'categories.read': ['admin', 'employee'],
  'categories.manage': ['admin'],
  'users.manage': ['admin'],
} as const satisfies Record<string, readonly UserRole[]>

export type Permission = keyof typeof permissions

export const roleHasPermission = (role: UserRole, permission: Permission): boolean =>
  (permissions[permission] as readonly UserRole[]).includes(role)
