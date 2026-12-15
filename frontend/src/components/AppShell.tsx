import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { useAuth } from '@/hooks/useAuth'
import type { EmployeeRole } from '@/types/auth'

const roleLabel: Record<EmployeeRole, string> = {
  admin: 'Admin',
  employee: 'Employee',
}

export function AppShell() {
  const { employee, logout } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  if (!employee) {
    return null
  }

  const onLogout = async () => {
    setLoggingOut(true)

    try {
      await logout()
      await navigate('/login', { replace: true })
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div>
            <p className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">
              ShelfMerch
            </p>
            <h1 className="text-lg font-semibold tracking-tight">Vendor Directory</h1>
          </div>
          <nav className="flex items-center gap-4 text-sm">
            <NavLink
              to="/vendors"
              className={({ isActive }) => (isActive ? 'font-medium' : 'text-muted-foreground')}
            >
              Vendors
            </NavLink>
            {employee.role === 'admin' ? (
              <NavLink
                to="/employees"
                className={({ isActive }) => (isActive ? 'font-medium' : 'text-muted-foreground')}
              >
                Employees
              </NavLink>
            ) : null}
          </nav>
          <div className="relative">
            <button
              type="button"
              className="rounded-lg border border-border bg-white px-3 py-2 text-left"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => {
                setMenuOpen((open) => !open)
              }}
            >
              <span className="block text-sm font-medium">{employee.name}</span>
              <span className="block text-xs text-muted-foreground">
                {roleLabel[employee.role]}
              </span>
            </button>
            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 z-10 mt-2 w-40 rounded-lg border border-border bg-white p-1 shadow-sm"
              >
                <button
                  type="button"
                  role="menuitem"
                  className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => {
                    void onLogout()
                  }}
                  disabled={loggingOut}
                >
                  {loggingOut ? 'Signing out' : 'Log out'}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        <Outlet />
      </main>
    </div>
  )
}
