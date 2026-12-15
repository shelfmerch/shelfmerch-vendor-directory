import { notify } from '@/lib/feedback'
import { useState } from 'react'
import { ChartNoAxesColumn, LoaderCircle, LogOut, Store, Tags, Users } from 'lucide-react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { useAuth } from '@/hooks/useAuth'

export function AppShell() {
  const { employee, logout } = useAuth()
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)
  if (!employee) return null

  const onLogout = async () => {
    setLoggingOut(true)
    try {
      await logout()
      notify('Logged out')
      await navigate('/login', { replace: true })
    } catch {
      // The API reports the failure. Keep the current session open.
    } finally {
      setLoggingOut(false)
    }
  }

  const initials = employee.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
  return (
    <div className="workspace">
      <aside className="rail">
        <Link to="/dashboard" className="brand">
          <img src="/shelfmerch.png" alt="ShelfMerch" width="146" />
        </Link>
        <nav aria-label="Main">
          <p>Overview</p>
          <NavLink to="/dashboard">
            <ChartNoAxesColumn />
            Dashboard
          </NavLink>
          <NavLink to="/vendors">
            <Store />
            Vendors
          </NavLink>
          {employee.role === 'admin' && (
            <NavLink to="/categories">
              <Tags />
              Categories
            </NavLink>
          )}
          {employee.role === 'admin' && (
            <>
              <p>Manage access</p>
              <NavLink to="/employees">
                <Users />
                Employees
              </NavLink>
            </>
          )}
        </nav>
        <div className="profile">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-full bg-neutral-200 text-[13px] font-semibold text-neutral-700"
            title={employee.name}
          >
            {initials}
          </span>
          <div className="min-w-0 flex-1 max-[800px]:hidden">
            <p className="truncate text-sm font-semibold" title={employee.name}>
              {employee.name}
            </p>
            <p className="text-xs font-normal text-neutral-600 capitalize">{employee.role}</p>
          </div>
          <button
            type="button"
            aria-label={loggingOut ? 'Signing out' : 'Log out'}
            title="Log out"
            className="grid size-9 shrink-0 place-items-center rounded-md text-base text-neutral-500 transition-colors hover:bg-neutral-200 hover:text-neutral-900 disabled:opacity-50 max-[800px]:size-11"
            onClick={() => void onLogout()}
            disabled={loggingOut}
          >
            {loggingOut ? (
              <LoaderCircle className="motion-safe:animate-spin" />
            ) : (
              <LogOut aria-hidden="true" />
            )}
          </button>
        </div>
      </aside>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
