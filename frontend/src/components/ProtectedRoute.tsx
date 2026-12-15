import { Navigate, Outlet } from 'react-router'
import { SessionScreen } from '@/components/SessionScreen'
import { useAuth } from '@/hooks/useAuth'

export function ProtectedRoute() {
  const { employee, loading } = useAuth()

  if (loading) {
    return <SessionScreen />
  }

  if (!employee) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}
