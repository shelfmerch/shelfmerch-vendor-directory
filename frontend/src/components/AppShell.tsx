import { notify } from '@/lib/feedback'
import { useState } from 'react'
import {
  ChartNoAxesColumn,
  Ellipsis,
  House,
  LoaderCircle,
  LogOut,
  Store,
  Tags,
  Users,
} from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useAuth } from '@/hooks/useAuth'

export function AppShell() {
  const { employee, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [loggingOut, setLoggingOut] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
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

  const vendorForm =
    location.pathname === '/vendors/new' || /^\/vendors\/[^/]+\/edit$/.test(location.pathname)
  const pageKey = location.pathname.split('/').filter(Boolean)[0] ?? 'dashboard'
  const initials = employee.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
  return (
    <div className={vendorForm ? 'workspace vendor-form-route' : 'workspace'}>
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
            Suppliers
          </NavLink>
          <NavLink to="/categories">
            <Tags />
            Categories
          </NavLink>
          {employee.role === 'admin' && (
            <>
              <p>Manage access</p>
              <NavLink to="/employees">
                <Users />
                Users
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
            <p className="text-xs font-normal text-neutral-600">
              {employee.role === 'admin' ? 'Admin' : 'User'}
            </p>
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
      <header className="mobile-top">
        <Link to="/dashboard" className="brand">
          <img src="/shelfmerch.png" alt="ShelfMerch" width="128" />
        </Link>
        <span className="mobile-avatar" title={employee.name}>
          {initials}
        </span>
      </header>
      <main>
        <div key={pageKey} className="page-transition">
          <Outlet />
        </div>
      </main>
      <nav className="tab-bar" aria-label="Mobile">
        <NavLink to="/dashboard">
          <House />
          Home
        </NavLink>
        <NavLink to="/vendors">
          <Store />
          Suppliers
        </NavLink>
        <NavLink to="/categories">
          <Tags />
          Categories
        </NavLink>
        <button
          type="button"
          className={location.pathname.startsWith('/employees') || moreOpen ? 'active' : undefined}
          onClick={() => setMoreOpen(true)}
        >
          <Ellipsis />
          More
        </button>
      </nav>
      <Dialog.Root open={moreOpen} onOpenChange={setMoreOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="more-overlay" />
          <Dialog.Content className="more-sheet" aria-describedby={undefined}>
            <Dialog.Title className="text-base font-semibold">Account</Dialog.Title>
            <p className="mt-3 text-sm font-semibold">{employee.name}</p>
            <p className="truncate text-sm text-neutral-500">{employee.email}</p>
            <p className="mt-1 text-xs font-medium tracking-wide text-neutral-500 uppercase">
              {employee.role === 'admin' ? 'Admin' : 'User'}
            </p>
            {employee.role === 'admin' ? (
              <Link to="/employees" className="more-link" onClick={() => setMoreOpen(false)}>
                <Users />
                Users
              </Link>
            ) : null}
            <button
              type="button"
              className="more-link"
              onClick={() => void onLogout()}
              disabled={loggingOut}
            >
              {loggingOut ? <LoaderCircle className="motion-safe:animate-spin" /> : <LogOut />}
              {loggingOut ? 'Signing out' : 'Sign out'}
            </button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
