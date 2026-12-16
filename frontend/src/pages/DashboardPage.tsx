import { CategoryTile } from '@/components/categories/CategoryTile'
import { CategoryChip } from '@/components/vendors/CategoryChip'
import { ChevronRight, Store, Tags } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/hooks/useAuth'
import { useCategories, useVendors } from '@/hooks/useVendors'
import type { VendorListQuery } from '@/types/vendor'

export function DashboardPage() {
  const { employee } = useAuth()
  const firstName = employee?.name?.trim().split(/\s+/)[0]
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
  const browseCategories = list?.slice(0, 6) ?? []
  return (
    <section>
      <header className="page-heading dashboard-heading">
        <h1>Welcome back{firstName && `, ${firstName}`} 👋</h1>
      </header>
      <div className="dashboard">
        <div className="grid min-w-0 content-start gap-4">
          <section className="panel">
            <header>
              <h2>Recent suppliers</h2>
              <Link to="/vendors">
                <span className="max-[800px]:hidden">View all suppliers</span>
                <span className="min-[801px]:hidden">View all</span>
                <ChevronRight />
              </Link>
            </header>
            {!recent.loading && recent.vendors?.data.length ? (
              recent.vendors.data.map((vendor, index) => (
                <Link
                  className={`summary-row vendor-link${index >= 3 ? ' more-recent' : ''}`}
                  key={vendor.id}
                  to={`/vendors?vendor=${vendor.id}`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{vendor.companyName}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {[vendor.city, vendor.state, vendor.country].filter(Boolean).join(', ')}
                    </p>
                    {vendor.categories.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {vendor.categories.map((category) => (
                          <CategoryChip key={category.id} categoryId={category.id} name={category.name} />
                        ))}
                      </div>
                    ) : null}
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
                  ? 'Loading suppliers…'
                  : recent.error
                    ? recent.error
                    : 'No suppliers yet'}
              </div>
            )}
          </section>
          <section className="panel desktop-categories">
            <header>
              <h2>Supplier categories</h2>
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
          <section className="panel mobile-browse">
            <header>
              <h2>Browse categories</h2>
              <Link to="/categories">
                View all <ChevronRight />
              </Link>
            </header>
            {browseCategories.length ? (
              <ul className="browse-categories">
                {browseCategories.map((category) => (
                  <li key={category.id}>
                    <CategoryTile name={category.name} to={`/vendors?categoryId=${category.id}`} />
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
              <dt>Active suppliers</dt>
              <dd>{activeCount ?? '—'}</dd>
              <dt>Inactive suppliers</dt>
              <dd>{inactiveCount ?? '—'}</dd>
              <dt className="font-semibold">Total suppliers</dt>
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
                Supplier directory <ChevronRight />
              </Link>
              {employee?.role === 'admin' && (
                <Link to="/employees">
                  Manage users <ChevronRight />
                </Link>
              )}
            </div>
          </section>
        </aside>
      </div>
    </section>
  )
}
