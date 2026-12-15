export type EmployeeRole = 'admin' | 'employee'

export type EmployeeProfile = {
  id: string
  name: string
  email: string
  role: EmployeeRole
}

export type AuthSuccess = {
  success: true
  message?: string
  data: EmployeeProfile
}
