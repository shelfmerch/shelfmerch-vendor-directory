import { ChevronRight, Store, Tags } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/hooks/useAuth'
import { useCategories, useVendors } from '@/hooks/useVendors'
import type { VendorListQuery } from '@/types/vendor'

export function DashboardPage() {
  const { employee } = useAuth()
  const recentQuery = useMemo<VendorListQuery>(
    () => ({ page: 1, limit: 5, sortBy: 'createdAt', sortOrder: 'desc' }),
    [],
  )
  const activeQuery = useMemo<VendorListQuery>(() => ({ page: 1, limit: 1, status: 'active' }), [])
  const inactiveQuery = useMemo<VendorListQuery>(
    () => ({ page: 1, limit: 1, status: 'inactive' }),
    [],
  )
  const recent = useVendors(recentQuery)
  const active = useVendors(activeQuery)
  const inactive = useVendors(inactiveQuery)
  const categories = useCategories()
  const total = recent.vendors?.pagination.total
  const activeCount = active.vendors?.pagination.total
  const inactiveCount = inactive.vendors?.pagination.total
  const list = categories?.value?.data
  return (
    <section>
      <header className="page-heading">
        <h1>Dashboard</h1>
      </header>
      <div className="dashboard">
        <div className="grid min-w-0 content-start gap-4">
          <section className="panel">
            <header>
              <h2>Recent vendors</h2>
              <Link to="/vendors">
                View all vendors <ChevronRight />
              </Link>
            </header>
            {!recent.loading && recent.vendors?.data.length ? (
              recent.vendors.data.map((vendor) => (
                <Link
                  className="summary-row vendor-link"
                  key={vendor.id}
                  to={`/vendors?vendor=${vendor.id}`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{vendor.companyName}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {[vendor.city, vendor.country].filter(Boolean).join(', ')}
                    </p>
                  </div>
                  <span className="state" data-status={vendor.status}>
                    {vendor.status}
                  </span>
                </Link>
              ))
            ) : (
              <div className="empty">
                <Store />
                {recent.loading
                  ? 'Loading vendors…'
                  : recent.error
                    ? recent.error
                    : 'No vendors yet'}
              </div>
            )}
          </section>
          <section className="panel">
            <header>
              <h2>Vendor categories</h2>
            </header>
            {list?.length ? (
              <ul className="category-list">
                {list.map((category) => (
                  <li key={category.id}>
                    <Tags />
                    <Link to={`/vendors?categoryId=${category.id}`}>{category.name}</Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty">
                <Tags />
                {!categories
                  ? 'Loading categories…'
                  : categories.failed
                    ? 'Unable to load categories.'
                    : 'No active categories'}
              </div>
            )}
          </section>
        </div>
        <aside className="grid content-start gap-4">
          <section className="panel">
            <header>
              <h2>Directory overview</h2>
            </header>
            <dl className="counts">
              <dt>Active vendors</dt>
              <dd>{activeCount ?? '—'}</dd>
              <dt>Inactive vendors</dt>
              <dd>{inactiveCount ?? '—'}</dd>
              <dt className="font-semibold">Total vendors</dt>
              <dd>
                <Link to="/vendors">{total ?? '—'}</Link>
              </dd>
              <dt>Active categories</dt>
              <dd>{list?.length ?? '—'}</dd>
            </dl>
            {(active.error || inactive.error) && (
              <p className="px-4 pb-4 text-sm text-muted-foreground">Status counts unavailable.</p>
            )}
          </section>
          <section className="panel">
            <header>
              <h2>Quick links</h2>
            </header>
            <div className="grid gap-4 p-4">
              <Link to="/vendors">
                Vendor directory <ChevronRight />
              </Link>
              {employee?.role === 'admin' && (
                <Link to="/employees">
                  Manage employees <ChevronRight />
                </Link>
              )}
            </div>
          </section>
        </aside>
      </div>
    </section>
  )
}
