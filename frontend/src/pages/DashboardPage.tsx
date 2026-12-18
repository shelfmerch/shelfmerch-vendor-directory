import { CategoryTile } from '@/components/categories/CategoryTile'
import { CategoryChip } from '@/components/vendors/CategoryChip'
import { ChevronRight, Package, Search, Store, Tags, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '@/hooks/useAuth'
import { useCategories, useVendors } from '@/hooks/useVendors'
import { listVendors } from '@/services/vendors'
import type { Vendor, VendorListQuery } from '@/types/vendor'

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
        <h1 className="dashboard-welcome">Welcome back{firstName && `, ${firstName}`} 👋</h1>
        <DashboardSearch categories={list ?? []} />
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

function DashboardSearch({ categories }: { categories: { id: string; name: string }[] }) {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 180)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim().slice(0, 100)), 250)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (!open || debounced.length === 0) {
      setVendors([])
      setLoading(false)
      setError(null)
      return
    }

    const controller = new AbortController()
    setLoading(true)
    setError(null)

    void listVendors({ page: 1, limit: 6, search: debounced, sortBy: 'companyName', sortOrder: 'asc' }, controller.signal)
      .then((body) => {
        setVendors(body.data)
        setLoading(false)
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        setVendors([])
        setLoading(false)
        setError(caught instanceof Error ? caught.message : 'Unable to search.')
      })

    return () => controller.abort()
  }, [open, debounced])

  const matchedCategories = useMemo(() => {
    const needle = debounced.toLowerCase()
    if (!needle) return []
    return categories
      .filter((category) => category.name.toLowerCase().includes(needle))
      .slice(0, 5)
  }, [categories, debounced])

  const showResults = open && debounced.length > 0
  const hasMatches = vendors.length > 0 || matchedCategories.length > 0

  const close = () => {
    setOpen(false)
    setQuery('')
    setDebounced('')
    setVendors([])
    setError(null)
  }

  const goToVendorsSearch = (value: string) => {
    const next = value.trim().slice(0, 100)
    if (!next) {
      void navigate('/vendors')
      return
    }
    void navigate(`/vendors?search=${encodeURIComponent(next)}`)
  }

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    goToVendorsSearch(query)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  }

  return (
    <div className="dashboard-search-wrap">
      <form
        className="dashboard-search"
        data-open={open ? '' : undefined}
        onSubmit={submit}
        role="search"
      >
        <button
          type="button"
          aria-label="Search suppliers"
          title="Search suppliers"
          className="dashboard-search-icon"
          tabIndex={open ? -1 : 0}
          onClick={() => {
            if (!open) setOpen(true)
          }}
        >
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => {
            window.setTimeout(() => {
              if (!document.activeElement?.closest('.dashboard-search-wrap')) {
                if (!query.trim()) close()
              }
            }, 0)
          }}
          placeholder="Search suppliers, categories, products…"
          aria-label="Search suppliers, categories, products"
          aria-expanded={showResults}
          aria-controls="dashboard-search-results"
          aria-hidden={!open}
          tabIndex={open ? 0 : -1}
          maxLength={100}
          readOnly={!open}
          autoComplete="off"
        />
        <button
          type="button"
          aria-label="Close search"
          className="dashboard-search-close"
          tabIndex={open ? 0 : -1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={close}
        >
          <X size={14} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </form>

      {showResults ? (
        <div
          id="dashboard-search-results"
          className="dashboard-search-results"
          onMouseDown={(event) => event.preventDefault()}
        >
          {loading ? <p className="dashboard-search-empty">Searching…</p> : null}
          {!loading && error ? <p className="dashboard-search-empty">{error}</p> : null}
          {!loading && !error && !hasMatches ? (
            <p className="dashboard-search-empty">No matches for “{debounced}”</p>
          ) : null}

          {!loading && matchedCategories.length > 0 ? (
            <div className="dashboard-search-group">
              <p className="dashboard-search-label">Categories</p>
              {matchedCategories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className="dashboard-search-item"
                  onClick={() => void navigate(`/vendors?categoryId=${category.id}`)}
                >
                  <Tags size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-left">{category.name}</span>
                </button>
              ))}
            </div>
          ) : null}

          {!loading && vendors.length > 0 ? (
            <div className="dashboard-search-group">
              <p className="dashboard-search-label">Suppliers</p>
              {vendors.map((vendor) => (
                <button
                  key={vendor.id}
                  type="button"
                  className="dashboard-search-item"
                  onClick={() => void navigate(`/vendors?vendor=${vendor.id}`)}
                >
                  <Store size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-left">
                    <span className="block truncate font-medium">{vendor.companyName}</span>
                    {vendor.productsOffered ? (
                      <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-neutral-500">
                        <Package size={12} aria-hidden="true" />
                        {vendor.productsOffered}
                      </span>
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {!loading && hasMatches ? (
            <button
              type="button"
              className="dashboard-search-more"
              onClick={() => goToVendorsSearch(debounced)}
            >
              View all results
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
