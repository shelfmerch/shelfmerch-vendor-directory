import { DashboardPage } from '@/pages/DashboardPage'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AdminRoute } from '@/components/AdminRoute'
import { AppShell } from '@/components/AppShell'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { SessionScreen } from '@/components/SessionScreen'
import { AuthProvider } from '@/context/AuthProvider'
import { useAuth } from '@/hooks/useAuth'
import { AcceptInvitationPage } from '@/pages/AcceptInvitationPage'
import { CategoriesPage } from '@/pages/CategoriesPage'
import { EmployeesPage } from '@/pages/EmployeesPage'
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { ResetPasswordPage } from '@/pages/ResetPasswordPage'
import { VendorFormPage } from '@/pages/VendorFormPage'
import { VendorsPage } from '@/pages/VendorsPage'

function RootRedirect() {
  const { employee, loading } = useAuth()

  if (loading) {
    return <SessionScreen />
  }

  return <Navigate to={employee ? '/dashboard' : '/login'} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/vendors" element={<VendorsPage />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route element={<AdminRoute />}>
                <Route path="/vendors/new" element={<VendorFormPage mode="create" />} />
                <Route path="/vendors/:id/edit" element={<VendorFormPage mode="edit" />} />
                <Route path="/employees" element={<EmployeesPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Route>
          <Route path="/" element={<RootRedirect />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
