import { Navigate, Outlet, useLocation } from 'react-router'
import { SessionScreen } from '@/components/SessionScreen'
import { useAuth } from '@/hooks/useAuth'

export function ProtectedRoute() {
  const { employee, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <SessionScreen />
  }

  if (!employee) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <Outlet />
}
