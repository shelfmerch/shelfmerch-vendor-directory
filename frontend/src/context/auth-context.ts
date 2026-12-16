import { createContext } from 'react'
import type { EmployeeProfile } from '@/types/auth'

export type AuthContextValue = {
  employee: EmployeeProfile | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  resetPassword: (token: string, password: string) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
