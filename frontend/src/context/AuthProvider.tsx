import { useEffect, useState, type ReactNode } from 'react'
import { AuthContext, type AuthContextValue } from '@/context/auth-context'
import { clearClientAuthState, currentEmployee, loginRequest, logoutRequest } from '@/services/api'
import { resetPassword as submitReset } from '@/services/employees'
import type { EmployeeProfile } from '@/types/auth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [employee, setEmployee] = useState<EmployeeProfile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()

    currentEmployee(controller.signal)
      .then((body) => {
        if (controller.signal.aborted) {
          return
        }

        setEmployee(body.data)
      })
      .catch(() => {
        if (controller.signal.aborted) {
          return
        }

        setEmployee(null)
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [])

  const login: AuthContextValue['login'] = async (email, password) => {
    const body = await loginRequest(email, password)
    setEmployee(body.data)
  }

  const logout: AuthContextValue['logout'] = async () => {
    await logoutRequest()
    setEmployee(null)
  }

  const resetPassword: AuthContextValue['resetPassword'] = async (token, password) => {
    await submitReset({ token, password })
    clearClientAuthState()
    setEmployee(null)
  }

  return (
    <AuthContext.Provider value={{ employee, loading, login, logout, resetPassword }}>
      {children}
    </AuthContext.Provider>
  )
}
