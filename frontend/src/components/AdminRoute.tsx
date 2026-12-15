import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/hooks/useAuth'

export function AdminRoute() {
  const { employee } = useAuth()

  if (!employee || employee.role !== 'admin') {
    return <Navigate to="/vendors" replace />
  }

  return <Outlet />
}
