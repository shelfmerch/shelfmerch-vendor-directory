import type { UserRole } from '../users/user.model.js'

export type EmployeeProfile = {
  id: string
  name: string
  email: string
  role: UserRole
}
