import { notify } from '@/lib/feedback'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { CategoryChip } from '@/components/vendors/CategoryChip'
import { VendorDetailsPanel } from '@/components/vendors/VendorDetailsPanel'
import {
  VendorFilterMenu,
  type VendorFilterDraft,
} from '@/components/vendors/VendorFilterMenu'
import { Button } from '@/components/ui/button'
import { DirectorySelect } from '@/components/ui/DirectorySelect'
import { useAuth } from '@/hooks/useAuth'
import { useMatchMedia } from '@/hooks/useMatchMedia'
import { useCategories, useVendor, useVendorFilters, useVendors } from '@/hooks/useVendors'
import { categoryTone } from '@/lib/category-colors'
import { contactLinks } from '@/lib/phone'
import { ApiError } from '@/services/api'
import { updateVendorStatus } from '@/services/vendors'
import type { DuplicateWarning, VendorListQuery, VendorSortBy, VendorSortOrder, VendorStatus } from '@/types/vendor'
import { ChevronRight, MapPin, MessageCircle, Phone, Plus, Search, Store, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'

const pageSize = 20
const objectId = /^[a-f\d]{24}$/i

const sorts = {
  contact: { label: 'Contact person first', sortBy: 'contactPersonFirst', sortOrder: 'desc' },
  recent: { label: 'Recently added', sortBy: 'createdAt', sortOrder: 'desc' },
  updated: { label: 'Recently updated', sortBy: 'updatedAt', sortOrder: 'desc' },
  company: { label: 'Company name', sortBy: 'companyName', sortOrder: 'asc' },
  country: { label: 'Country', sortBy: 'country', sortOrder: 'asc' },
} as const

type SortKey = keyof typeof sorts

const matchLabels: Record<DuplicateWarning['matchedOn'][number], string> = {
  companyName: 'Company name',
  mobileNumber: 'Mobile number',
  alternateMobileNumber: 'Alternative mobile number',
  email: 'Email',
}

type NoticeState = {
  notice?: string
  duplicates?: DuplicateWarning[]
  savedId?: string
}

const readSort = (value: string | null): SortKey =>
  value && value in sorts ? (value as SortKey) : 'contact'

const readQuery = (params: URLSearchParams): VendorListQuery => {
  const page = Number(params.get('page') ?? '1')
  const sort = sorts[readSort(params.get('sort'))]
  const status = params.get('status')

  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    limit: pageSize,
    search: params.get('search') ?? '',
    categoryId: (params.get('categoryId') ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => objectId.test(id)),
    country: params.get('country') ?? '',
    state: params.get('state') ?? '',
    city: params.get('city') ?? '',
    status: status === 'active' || status === 'inactive' ? status : '',
    sortBy: sort.sortBy as VendorSortBy,
    sortOrder: sort.sortOrder as VendorSortOrder,
  }
}

const place = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join(', ')

const emptyDraft = (): VendorFilterDraft => ({
  categoryId: [],
  country: '',
  state: '',
  city: '',
  status: '',
})

const draftFromQuery = (query: VendorListQuery): VendorFilterDraft => ({
  categoryId: query.categoryId ?? [],
  country: query.country ?? '',
  state: query.state ?? '',
  city: query.city ?? '',
  status: query.status ?? '',
})

export function VendorsPage() {
  const { employee } = useAuth()
  const narrow = useMatchMedia('(max-width: 800px)')
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const paramKey = params.toString()
  const listQuery = useMemo(() => readQuery(new URLSearchParams(paramKey)), [paramKey])
  const filterQuery = useMemo(
    () => ({
      status: listQuery.status,
      categoryId: listQuery.categoryId,
      country: listQuery.country,
      state: listQuery.state,
    }),
    [listQuery],
  )
  const [menuOpen, setMenuOpen] = useState(false)
  const [draft, setDraft] = useState<VendorFilterDraft>(emptyDraft)
  const optionQuery = useMemo(
    () =>
      menuOpen
        ? {
            status: draft.status,
            categoryId: draft.categoryId,
            country: draft.country,
            state: draft.state,
          }
        : filterQuery,
    [menuOpen, draft, filterQuery],
  )
  const { vendors, loading, error, reload } = useVendors(listQuery)
  const filters = useVendorFilters(optionQuery)
  const visibleDraft = useMemo(() => {
    if (!menuOpen || !filters.options) {
      return draft
    }

    const options = filters.options

    if (draft.country && !options.countries.includes(draft.country)) {
      return { ...draft, country: '', state: '', city: '' }
    }

    if (draft.state && !options.states.includes(draft.state)) {
      return { ...draft, state: '', city: '' }
    }

    if (draft.city && !options.cities.includes(draft.city)) {
      return { ...draft, city: '' }
    }

    return draft
  }, [menuOpen, filters.options, draft])
  const categories = useCategories()
  const selectedId = params.get('vendor')
  const details = useVendor(selectedId && objectId.test(selectedId) ? selectedId : null)
  const urlSearch = listQuery.search ?? ''
  const [searchInput, setSearchInput] = useState(urlSearch)
  const [seenSearch, setSeenSearch] = useState(urlSearch)
  const routeNotice = location.state as NoticeState | null
  const [banner, setBanner] = useState<NoticeState | null>(routeNotice?.savedId ? routeNotice : null)
  const [appliedSave, setAppliedSave] = useState<string | null>(routeNotice?.savedId ?? null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [confirmStatus, setConfirmStatus] = useState(false)

  if (urlSearch !== seenSearch) {
    setSeenSearch(urlSearch)
    setSearchInput(urlSearch)
  }

  if (visibleDraft !== draft) {
    setDraft(visibleDraft)
  }

  if (routeNotice?.savedId && appliedSave !== routeNotice.savedId) {
    setAppliedSave(routeNotice.savedId)
    setBanner(routeNotice)
  }

  const notice = banner?.notice ?? null
  const duplicates = banner?.duplicates ?? []
  const isAdmin = employee?.role === 'admin'
  const activeFilters = Boolean(
    listQuery.search ||
      (listQuery.categoryId && listQuery.categoryId.length > 0) ||
      listQuery.country ||
      listQuery.state ||
      listQuery.city ||
      listQuery.status,
  )

  const update = useCallback(
    (patch: Record<string, string | null>, resetPage = true) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)

          for (const [key, value] of Object.entries(patch)) {
            if (value) next.set(key, value)
            else next.delete(key)
          }

          if (resetPage) next.delete('page')
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = searchInput.trim()

      if (next === (listQuery.search ?? '')) {
        return
      }

      if (next.length > 100) {
        return
      }

      update({ search: next || null })
    }, 300)

    return () => window.clearTimeout(handle)
  }, [searchInput, listQuery.search, update])

  useEffect(() => {
    if (menuOpen || !filters.options) {
      return
    }

    const country = listQuery.country ?? ''
    const state = listQuery.state ?? ''
    const city = listQuery.city ?? ''
    const next = new URLSearchParams(paramKey)
    let changed = false

    if (country && !filters.options.countries.includes(country)) {
      next.delete('country')
      next.delete('state')
      next.delete('city')
      next.delete('page')
      changed = true
    } else if (state && !filters.options.states.includes(state)) {
      next.delete('state')
      next.delete('city')
      next.delete('page')
      changed = true
    } else if (city && !filters.options.cities.includes(city)) {
      next.delete('city')
      next.delete('page')
      changed = true
    }

    if (changed) {
      setParams(next, { replace: true })
    }
  }, [menuOpen, filters.options, listQuery.country, listQuery.state, listQuery.city, paramKey, setParams])

  useEffect(() => {
    if (!vendors) {
      return
    }

    const page = listQuery.page ?? 1

    if (page > 1 && page > vendors.pagination.totalPages) {
      update({ page: String(Math.max(vendors.pagination.totalPages, 1)) }, false)
    }
  }, [vendors, listQuery.page, update])

  const categoryNames = useMemo(() => {
    const names = new Map<string, string>()

    for (const category of categories?.value?.data ?? []) {
      names.set(category.id, category.name)
    }

    for (const category of filters.options?.categories ?? []) {
      names.set(category.id, category.name)
    }

    return names
  }, [categories, filters.options])

  const categoryOptions = useMemo(() => {
    const options = new Map<string, { value: string; label: string }>()

    for (const category of filters.options?.categories ?? []) {
      options.set(category.id, { value: category.id, label: category.name })
    }

    for (const id of menuOpen ? visibleDraft.categoryId : (listQuery.categoryId ?? [])) {
      if (!options.has(id)) {
        options.set(id, { value: id, label: categoryNames.get(id) ?? 'Selected category' })
      }
    }

    return [...options.values()].sort((left, right) => left.label.localeCompare(right.label, 'en'))
  }, [filters.options, listQuery, categoryNames, menuOpen, visibleDraft])

  const clearFilters = () => {
    setSearchInput('')
    setDraft(emptyDraft())
    update({
      search: null,
      categoryId: null,
      country: null,
      state: null,
      city: null,
      status: null,
    })
  }

  const applyFilters = () => {
    update({
      categoryId: visibleDraft.categoryId.length > 0 ? visibleDraft.categoryId.join(',') : null,
      country: visibleDraft.country || null,
      state: visibleDraft.state || null,
      city: visibleDraft.city || null,
      status: visibleDraft.status || null,
    })
    setMenuOpen(false)
  }

  const clearMenuFilters = () => {
    setDraft(emptyDraft())
    update({
      categoryId: null,
      country: null,
      state: null,
      city: null,
      status: null,
    })
    setMenuOpen(false)
  }

  const filterCount =
    (listQuery.categoryId?.length ?? 0) +
    (listQuery.country ? 1 : 0) +
    (listQuery.state ? 1 : 0) +
    (listQuery.city ? 1 : 0) +
    (listQuery.status ? 1 : 0)

  const removeCategory = (id: string) => {
    const next = (listQuery.categoryId ?? []).filter((item) => item !== id)
    update({ categoryId: next.length > 0 ? next.join(',') : null })
  }

  const changeStatus = async () => {
    if (!details.vendor) return

    const next: VendorStatus = details.vendor.status === 'active' ? 'inactive' : 'active'
    setPending(true)
    setStatusError(null)

    try {
      await updateVendorStatus(details.vendor.id, next)
      notify(next === 'active' ? 'Supplier activated' : 'Supplier deactivated')
      setBanner(null)
      setConfirmStatus(false)
      reload()
      details.reload()
    } catch (caught) {
      setStatusError(
        caught instanceof ApiError ? caught.message : 'Unable to update the supplier status.',
      )
      setConfirmStatus(false)
    } finally {
      setPending(false)
    }
  }

  const pagination = vendors?.pagination
  const page = pagination?.page ?? listQuery.page ?? 1
  const from = pagination && pagination.total > 0 ? (page - 1) * pagination.limit + 1 : 0
  const to = pagination ? Math.min(page * pagination.limit, pagination.total) : 0
  const rows = vendors?.data ?? []
  const directoryEmpty = !loading && !error && rows.length === 0 && !activeFilters

  return (
    <section className="vendors-page">
      <header className="page-heading vendors-heading">
        <div>
          <div className="vendors-title">
            <h1>Suppliers</h1>
            {pagination ? (
              <span className="vendor-count-pill" aria-label={`${pagination.total} matching suppliers`}>
                {pagination.total}
              </span>
            ) : null}
          </div>
          <p className="vendors-subtitle mt-1 text-sm font-normal text-neutral-500">
            Manage all your suppliers in one place.
          </p>
        </div>
        {isAdmin ? (
          <Button type="button" className="vendors-add h-9 rounded-md px-3" asChild>
            <Link to="/vendors/new" aria-label="Add Supplier" title="Add Supplier">
              <Plus />
              <span className="vendors-add-label">Add Supplier</span>
            </Link>
          </Button>
        ) : null}
      </header>

      {notice && duplicates.length > 0 ? (
        <div className="mb-4 rounded-lg border bg-white px-4 py-3 text-sm">
          <p>
            {notice}.
            {duplicates.length > 0
              ? ' Possible duplicate suppliers were found. The record was still saved.'
              : ''}
          </p>
          {duplicates.length > 0 ? (
            <ul className="mt-2 grid gap-1">
              {duplicates.map((match) => (
                <li key={match.id}>
                  <button
                    type="button"
                    className="font-medium text-[#066ac9] underline-offset-4 hover:underline"
                    onClick={() => update({ vendor: match.id }, false)}
                  >
                    {match.companyName}
                  </button>
                  <span className="text-neutral-500">
                    {' '}
                    · {match.matchedOn.map((field) => matchLabels[field]).join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="panel vendors-panel">
        {!directoryEmpty ? (
          <>
            <div className="vendor-toolbar">
              <div className="vendor-search-row">
                <label className="vendor-search">
                  <Search size={16} />
                  <input
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder={
                      narrow
                        ? 'Search suppliers...'
                        : 'Search suppliers, categories, contacts, or locations'
                    }
                    aria-label="Search suppliers"
                    maxLength={100}
                  />
                </label>
                <VendorFilterMenu
                  open={menuOpen}
                  count={filterCount}
                  draft={visibleDraft}
                  categoryOptions={categoryOptions}
                  countries={filters.options?.countries ?? []}
                  states={filters.options?.states ?? []}
                  cities={filters.options?.cities ?? []}
                  loading={filters.loading && !filters.options}
                  onOpenChange={(open) => {
                    if (open) setDraft(draftFromQuery(listQuery))
                    setMenuOpen(open)
                  }}
                  onChange={setDraft}
                  onApply={applyFilters}
                  onClear={clearMenuFilters}
                />
              </div>
              <DirectorySelect
                label="Sort suppliers"
                className="vendor-sort min-w-36 shrink-0"
                value={readSort(params.get('sort'))}
                options={{
                  contact: sorts.contact.label,
                  recent: sorts.recent.label,
                  updated: sorts.updated.label,
                  company: sorts.company.label,
                  country: sorts.country.label,
                }}
                onChange={(sort) => update({ sort: sort === 'contact' ? null : sort })}
              />
            </div>
            {filterCount > 0 ? (
              <div className="vendor-chips">
                {(listQuery.categoryId ?? []).map((id) => {
                  const name = categoryNames.get(id) ?? 'Category'
                  const tone = categoryTone(id, name)

                  return (
                    <button
                      key={id}
                      type="button"
                      className="vendor-chip category-filter-chip"
                      style={{ backgroundColor: tone.background, color: tone.text }}
                      aria-label={`Remove ${name} filter`}
                      onClick={() => removeCategory(id)}
                    >
                      <span>{name}</span>
                      <X size={14} className="shrink-0" />
                    </button>
                  )
                })}
                {listQuery.country ? (
                  <button
                    type="button"
                    className="vendor-chip"
                    aria-label={`Remove country ${listQuery.country}`}
                    onClick={() => update({ country: null, state: null, city: null })}
                  >
                    <span>{listQuery.country}</span>
                    <X size={14} className="shrink-0" />
                  </button>
                ) : null}
                {listQuery.state ? (
                  <button
                    type="button"
                    className="vendor-chip"
                    aria-label={`Remove state ${listQuery.state}`}
                    onClick={() => update({ state: null, city: null })}
                  >
                    <span>{listQuery.state}</span>
                    <X size={14} className="shrink-0" />
                  </button>
                ) : null}
                {listQuery.city ? (
                  <button
                    type="button"
                    className="vendor-chip"
                    aria-label={`Remove city ${listQuery.city}`}
                    onClick={() => update({ city: null })}
                  >
                    <span>{listQuery.city}</span>
                    <X size={14} className="shrink-0" />
                  </button>
                ) : null}
                {listQuery.status ? (
                  <button
                    type="button"
                    className="vendor-chip"
                    aria-label={`Remove ${listQuery.status} status filter`}
                    onClick={() => update({ status: null })}
                  >
                    <span className="capitalize">{listQuery.status}</span>
                    <X size={14} className="shrink-0" />
                  </button>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}
        {filters.error ? <p className="px-4 pb-3 text-sm text-destructive">{filters.error}</p> : null}
        {statusError ? (
          <p role="alert" className="px-4 pb-3 text-sm text-destructive">
            {statusError}
          </p>
        ) : null}
        {searchInput.trim().length > 100 ? (
          <p className="px-4 pb-3 text-sm text-destructive">Search must be 100 characters or fewer.</p>
        ) : null}

        {error ? (
          <div className="empty" role="alert">
            <p>{error}</p>
            <Button type="button" variant="outline" onClick={() => reload()}>
              Try again
            </Button>
          </div>
        ) : loading ? (
          <div className="grid gap-3 p-4" aria-hidden="true">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-md bg-neutral-100" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="empty">
            {activeFilters ? (
              <>
                <p>No matching suppliers found</p>
                <Button type="button" variant="outline" onClick={clearFilters}>
                  Clear Filters
                </Button>
              </>
            ) : (
              <>
                <Store aria-hidden="true" />
                <p>No suppliers yet</p>
              </>
            )}
          </div>
        ) : (
          <>
          <div className="vendor-table overflow-x-auto border-t">
            <table className="w-full min-w-[960px] text-sm">
              <thead>
                <tr>
                  <th>Supplier / Company Name</th>
                  <th>Contact Person</th>
                  <th>Product Categories</th>
                  <th>Location</th>
                  <th>Mobile Number</th>
                  <th>MOQ</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((vendor) => (
                  <tr
                    key={vendor.id}
                    className="cursor-pointer"
                    onClick={() => update({ vendor: vendor.id }, false)}
                  >
                    <td data-label="Supplier" className="font-medium">
                      {vendor.companyName}
                    </td>
                    <td data-label="Contact">{vendor.contactPerson || '—'}</td>
                    <td data-label="Categories">
                      <span className="vendor-table-categories">
                        {vendor.categories.map((category) => (
                          <CategoryChip key={category.id} categoryId={category.id} name={category.name} />
                        ))}
                      </span>
                    </td>
                    <td data-label="Location">{place(vendor.city, vendor.state, vendor.country) || '—'}</td>
                    <td data-label="Mobile">{vendor.mobileNumber || '—'}</td>
                    <td data-label="MOQ">{vendor.moq || '—'}</td>
                    <td data-label="Status">
                      <span className="state" data-status={vendor.status}>
                        {vendor.status}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <div className="vendor-table-actions">
                        <button
                          type="button"
                          className="text-sm font-medium text-[#066ac9] underline-offset-4 hover:underline"
                          onClick={(event) => {
                            event.stopPropagation()
                            update({ vendor: vendor.id }, false)
                          }}
                        >
                          View
                        </button>
                        {isAdmin ? (
                          <Link
                            to={`/vendors/${vendor.id}/edit`}
                            className="text-sm font-medium text-[#066ac9] no-underline underline-offset-4 hover:underline"
                            onClick={(event) => event.stopPropagation()}
                          >
                            Edit
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="vendor-cards">
            {rows.map((vendor) => {
              const links = contactLinks(vendor.mobileNumber)
              const location = place(vendor.city, vendor.state, vendor.country)
              return (
                <li key={vendor.id}>
                  <article className="vendor-card">
                    <button
                      type="button"
                      className="vendor-card-main"
                      onClick={() => update({ vendor: vendor.id }, false)}
                    >
                      <span className="vendor-card-title">
                        <span className="vendor-card-name">{vendor.companyName}</span>
                        <span className="state shrink-0" data-status={vendor.status}>
                          {vendor.status}
                        </span>
                      </span>
                      {location ? (
                        <span className="vendor-card-place">
                          <MapPin aria-hidden="true" />
                          {location}
                        </span>
                      ) : null}
                      {vendor.categories.length > 0 ? (
                        <span className="vendor-card-chips">
                          {vendor.categories.map((category) => (
                            <CategoryChip key={category.id} categoryId={category.id} name={category.name} />
                          ))}
                        </span>
                      ) : null}
                      {vendor.mobileNumber || vendor.moq ? (
                        <span className="vendor-card-facts">
                          {vendor.mobileNumber ? <span>{vendor.mobileNumber}</span> : null}
                          {vendor.moq ? <span className="vendor-card-moq">MOQ: {vendor.moq}</span> : null}
                        </span>
                      ) : null}
                    </button>
                    <div className="vendor-card-actions">
                      <span className="vendor-card-contacts">
                        {links.call ? (
                          <a className="vendor-action" href={links.call}>
                            <Phone size={14} /> Call
                          </a>
                        ) : null}
                        {links.whatsapp ? (
                          <a className="vendor-action" href={links.whatsapp} target="_blank" rel="noopener noreferrer">
                            <MessageCircle size={14} /> WhatsApp
                          </a>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        className="vendor-card-view"
                        onClick={() => update({ vendor: vendor.id }, false)}
                      >
                        View
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
          </>
        )}

        {pagination && !error && !directoryEmpty ? (
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm">
            <p className="text-neutral-500">
              {pagination.total === 0
                ? '0 suppliers'
                : `${from}–${to} of ${pagination.total} supplier${pagination.total === 1 ? '' : 's'}`}
            </p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => update({ page: String(page - 1) }, false)}
              >
                Previous
              </button>
              <span>
                Page {pagination.totalPages === 0 ? 1 : page} of {Math.max(pagination.totalPages, 1)}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => update({ page: String(page + 1) }, false)}
              >
                Next
              </button>
            </div>
          </footer>
        ) : null}
      </div>

      {selectedId ? (
        <VendorDetailsPanel
          vendor={details.vendor}
          loading={details.loading}
          error={objectId.test(selectedId) ? details.error : 'Supplier id is invalid'}
          isAdmin={isAdmin}
          onClose={() => update({ vendor: null }, false)}
          onStatus={() => setConfirmStatus(true)}
        />
      ) : null}

      {confirmStatus && details.vendor ? (
        <ConfirmDialog
          title={details.vendor.status === 'active' ? 'Deactivate supplier' : 'Activate supplier'}
          body={
            details.vendor.status === 'active'
              ? 'Deactivation keeps this supplier, including contacts, categories, and history. It can be activated again later.'
              : 'This supplier will be marked active and remain available to every user.'
          }
          confirmLabel={details.vendor.status === 'active' ? 'Deactivate' : 'Activate'}
          pending={pending}
          onCancel={() => setConfirmStatus(false)}
          onConfirm={() => void changeStatus()}
        />
      ) : null}
    </section>
  )
}
