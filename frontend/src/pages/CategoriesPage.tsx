import { CategoryTile } from '@/components/categories/CategoryTile'
import { notify } from '@/lib/feedback'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { DirectorySelect } from '@/components/ui/DirectorySelect'
import { useAuth } from '@/hooks/useAuth'
import { useMatchMedia } from '@/hooks/useMatchMedia'
import { ApiError } from '@/services/api'
import {
  createCategory,
  listAdminCategories,
  listCategoryDirectory,
  renameCategory,
  updateCategoryStatus,
} from '@/services/categories'
import type { CategoryBrowse, CategoryStatusFilter } from '@/types/category'
import { Dialog, DropdownMenu } from 'radix-ui'
import { MoreHorizontal, Plus, Search, SlidersHorizontal, Tags, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'

const fieldClass = 'directory-control mt-1.5 w-full px-3'

type NameDialog =
  | { mode: 'create' }
  | { mode: 'edit'; category: CategoryBrowse }

type StatusConfirm = {
  category: CategoryBrowse
  isActive: boolean
}

const messageFrom = (error: unknown, fallback: string): string => {
  if (!(error instanceof ApiError) || error.redirecting) {
    return error instanceof ApiError ? '' : fallback
  }

  const field = error.details.find((item) => item.path === 'name')
  return field?.message || error.message || fallback
}

export function CategoriesPage() {
  const { employee } = useAuth()
  const isAdmin = employee?.role === 'admin'
  const [items, setItems] = useState<CategoryBrowse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<CategoryStatusFilter>('all')
  const [reloadKey, setReloadKey] = useState(0)
  const [nameDialog, setNameDialog] = useState<NameDialog | null>(null)
  const [statusConfirm, setStatusConfirm] = useState<StatusConfirm | null>(null)
  const [pending, setPending] = useState(false)
  const [seen, setSeen] = useState(false)
  const narrow = useMatchMedia('(max-width: 800px)')

  useEffect(() => {
    const controller = new AbortController()
    const handle = window.setTimeout(() => {
      setLoading(true)
      setError(null)

      const request = isAdmin
        ? listAdminCategories({ status, search }, controller.signal)
        : listCategoryDirectory(search, controller.signal)

      request
        .then((body) => {
          if (!controller.signal.aborted) {
            setItems(body.data)
          }
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) {
            return
          }

          setError(caught instanceof ApiError ? caught.message : 'Unable to load categories.')
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false)
            setSeen(true)
          }
        })
    }, 300)

    return () => {
      controller.abort()
      window.clearTimeout(handle)
    }
  }, [isAdmin, search, status, reloadKey])

  const saveName = async (name: string): Promise<string | null> => {
    setPending(true)

    try {
      if (nameDialog?.mode === 'edit') {
        await renameCategory(nameDialog.category.id, name)
        notify('Category renamed')
      } else {
        await createCategory(name)
        notify('Category created')
      }

      setNameDialog(null)
      setReloadKey((value) => value + 1)
      return null
    } catch (caught) {
      return messageFrom(caught, 'Unable to save the category.') || null
    } finally {
      setPending(false)
    }
  }

  const changeStatus = async () => {
    if (!statusConfirm) return

    setPending(true)
    setError(null)

    try {
      await updateCategoryStatus(statusConfirm.category.id, statusConfirm.isActive)
      notify(statusConfirm.isActive ? 'Category activated' : 'Category deactivated')
      setStatusConfirm(null)
      setReloadKey((value) => value + 1)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to update the category.')
      setStatusConfirm(null)
    } finally {
      setPending(false)
    }
  }

  const filtered = Boolean(search.trim()) || (isAdmin && status !== 'all')
  const columns = isAdmin ? 4 : 2
  const directoryEmpty = seen && !loading && !error && items.length === 0 && !filtered

  return (
    <section className="categories-page">
      <header className="page-heading categories-heading">
        <div>
          <div className="categories-title">
            <h1>Categories</h1>
            {seen && !directoryEmpty ? (
              <span className="vendor-count-pill" aria-label={`${items.length} matching categories`}>
                {items.length}
              </span>
            ) : null}
          </div>
          <p className="categories-subtitle mt-1 text-sm font-normal text-neutral-500">
            Organize your suppliers by product category.
          </p>
        </div>
        {isAdmin ? (
          <Button
            type="button"
            className="categories-add h-9 rounded-md px-3"
            aria-label="Add Category"
            title="Add Category"
            onClick={() => setNameDialog({ mode: 'create' })}
          >
            <Plus />
            <span className="categories-add-label">Add Category</span>
          </Button>
        ) : null}
      </header>

      <div className="panel categories-panel">
        {!directoryEmpty ? (
          <div className="vendor-toolbar">
            <div className="vendor-search-row">
              <label className="vendor-search">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={narrow ? 'Search categories...' : 'Search categories'}
                  aria-label="Search categories"
                  maxLength={80}
                />
              </label>
              {isAdmin && narrow ? <CategoryStatusSheet status={status} onChange={setStatus} /> : null}
            </div>
            {isAdmin ? (
              <DirectorySelect
                label="Filter categories by status"
                className="category-status min-w-36 shrink-0"
                value={status}
                options={{ all: 'All', active: 'Active', inactive: 'Inactive' }}
                onChange={setStatus}
              />
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        {directoryEmpty ? (
          <div className="empty">
            <Tags aria-hidden="true" />
            <p>No categories yet</p>
          </div>
        ) : (
          <>
            <div className="category-table overflow-x-auto">
              <table className={`w-full text-sm ${isAdmin ? 'min-w-[640px]' : 'min-w-[28rem]'}`}>
                <thead>
                  <tr>
                    <th>Category name</th>
                    <th>Suppliers</th>
                    {isAdmin ? <th>Status</th> : null}
                    {isAdmin ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {loading && items.length === 0 ? (
                    <tr>
                      <td className="text-neutral-500" colSpan={columns}>
                        Loading categories
                      </td>
                    </tr>
                  ) : null}
                  {!loading && !error && items.length === 0 ? (
                    <tr>
                      <td className="text-neutral-500" colSpan={columns}>
                        {filtered ? 'No matching categories found' : 'No categories yet'}
                      </td>
                    </tr>
                  ) : null}
                  {items.map((category) => (
                    <tr key={category.id}>
                      <td data-label="Category" className="font-medium">
                        <Link className="category-link" to={`/vendors?categoryId=${category.id}`}>
                          {category.name}
                        </Link>
                      </td>
                      <td data-label="Suppliers">
                        <Link
                          className="category-count"
                          to={`/vendors?categoryId=${category.id}`}
                          aria-label={`${category.vendorCount} ${category.vendorCount === 1 ? 'supplier' : 'suppliers'} in ${category.name}`}
                        >
                          {category.vendorCount}
                        </Link>
                      </td>
                      {isAdmin ? (
                        <td data-label="Status">
                          <span className="state" data-status={category.isActive ? 'active' : 'inactive'}>
                            {category.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                      ) : null}
                      {isAdmin ? (
                        <td data-label="Actions">
                          <div className="category-table-actions">
                            <CategoryActions
                              category={category}
                              onRename={() => setNameDialog({ mode: 'edit', category })}
                              onStatus={() =>
                                setStatusConfirm({ category, isActive: !category.isActive })
                              }
                            />
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="category-cards">
              {loading && items.length === 0 ? (
                <li className="text-sm text-neutral-500">Loading categories</li>
              ) : null}
              {!loading && !error && items.length === 0 ? (
                <li className="text-sm text-neutral-500">
                  {filtered ? 'No matching categories found' : 'No categories yet'}
                </li>
              ) : null}
              {items.map((category) => (
                <li key={category.id} className="category-card">
                  <CategoryTile name={category.name} to={`/vendors?categoryId=${category.id}`} arrow={false}>
                    <span className="category-tile-meta">
                      {category.vendorCount} {category.vendorCount === 1 ? 'supplier' : 'suppliers'}
                    </span>
                    <span className="state" data-status={category.isActive ? 'active' : 'inactive'}>
                      {category.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </CategoryTile>
                  {isAdmin ? (
                    <div className="category-card-actions" onClick={(event) => event.stopPropagation()}>
                      <CategoryActions
                        category={category}
                        onRename={() => setNameDialog({ mode: 'edit', category })}
                        onStatus={() => setStatusConfirm({ category, isActive: !category.isActive })}
                      />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {isAdmin && nameDialog ? (
        <CategoryNameDialog
          key={nameDialog.mode === 'edit' ? nameDialog.category.id : 'create'}
          mode={nameDialog.mode}
          initialName={nameDialog.mode === 'edit' ? nameDialog.category.name : ''}
          pending={pending}
          onCancel={() => {
            if (!pending) setNameDialog(null)
          }}
          onSubmit={saveName}
        />
      ) : null}

      {isAdmin && statusConfirm ? (
        <ConfirmDialog
          title={statusConfirm.isActive ? 'Activate category' : 'Deactivate category'}
          body={
            statusConfirm.isActive
              ? `${statusConfirm.category.name} will be available when adding or editing suppliers.`
              : `Deactivating ${statusConfirm.category.name} hides it from new supplier selections. Suppliers already assigned to it stay associated with this category.`
          }
          confirmLabel={statusConfirm.isActive ? 'Activate' : 'Deactivate'}
          pending={pending}
          onCancel={() => {
            if (!pending) setStatusConfirm(null)
          }}
          onConfirm={() => void changeStatus()}
        />
      ) : null}
    </section>
  )
}

function CategoryStatusSheet({
  status,
  onChange,
}: {
  status: CategoryStatusFilter
  onChange: (status: CategoryStatusFilter) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<CategoryStatusFilter>(status)
  const count = status === 'all' ? 0 : 1
  const options: { value: CategoryStatusFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
  ]

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(status)
        setOpen(next)
      }}
    >
      <Dialog.Trigger
        type="button"
        className="category-filter-button directory-control inline-flex shrink-0 items-center justify-center"
        aria-label={count > 0 ? `Filters, ${count} active` : 'Filters'}
      >
        <SlidersHorizontal size={16} />
        <span className="vendor-filter-label">Filters</span>
        {count > 0 ? <span className="vendor-filter-count">{count}</span> : null}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="more-overlay" />
        <Dialog.Content className="vendor-filter-sheet fixed z-[70] flex flex-col bg-white text-sm shadow-[0_-8px_24px_#00000014]">
          <div className="flex items-center justify-between gap-3 px-3 pt-3">
            <Dialog.Title className="font-medium">Filters</Dialog.Title>
            <Dialog.Close
              type="button"
              className="grid size-11 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-black"
              aria-label="Close filters"
            >
              <X size={16} />
            </Dialog.Close>
          </div>
          <div className="grid gap-2 px-3 py-3" role="radiogroup" aria-label="Category status">
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={draft === option.value}
                className="category-status-option"
                data-checked={draft === option.value ? '' : undefined}
                onClick={() => setDraft(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 border-t px-3 py-3">
            <button
              type="button"
              className="h-11 px-1 text-sm font-medium disabled:text-neutral-400"
              disabled={draft === 'all' && status === 'all'}
              onClick={() => setDraft('all')}
            >
              Clear All
            </button>
            <Button
              type="button"
              className="h-11 rounded-md px-3"
              onClick={() => {
                onChange(draft)
                setOpen(false)
              }}
            >
              Apply Filters
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function CategoryActions({
  category,
  onRename,
  onStatus,
}: {
  category: CategoryBrowse
  onRename: () => void
  onStatus: () => void
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        type="button"
        aria-label={`Actions for ${category.name}`}
        className="grid size-8 place-items-center rounded-md text-neutral-600 hover:bg-neutral-100 hover:text-black"
      >
        <MoreHorizontal size={16} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-40 min-w-36 rounded-lg border bg-white p-1 text-sm shadow-[0_4px_16px_#00000012]"
        >
          <DropdownMenu.Item
            className="cursor-pointer rounded-md px-2 py-1.5 outline-none data-highlighted:bg-neutral-100"
            onSelect={onRename}
          >
            Rename
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className="cursor-pointer rounded-md px-2 py-1.5 outline-none data-highlighted:bg-neutral-100"
            onSelect={onStatus}
          >
            {category.isActive ? 'Deactivate' : 'Activate'}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

function CategoryNameDialog({
  mode,
  initialName,
  pending,
  onCancel,
  onSubmit,
}: {
  mode: 'create' | 'edit'
  initialName: string
  pending: boolean
  onCancel: () => void
  onSubmit: (name: string) => Promise<string | null>
}) {
  const [name, setName] = useState(initialName)
  const [error, setError] = useState<string | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()

    if (!trimmed) {
      notify('Enter a category name', 'error')
      setError('Enter a category name')
      return
    }

    setError(null)
    void onSubmit(trimmed).then((message) => {
      if (message) setError(message)
    })
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) onCancel()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-black/25" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-30 w-[min(24rem,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-white text-sm shadow-[0_4px_16px_#00000012]"
        >
          <form onSubmit={submit}>
            <header className="flex items-center justify-between border-b px-4 py-3">
              <Dialog.Title className="text-base font-semibold">
                {mode === 'create' ? 'Add Category' : 'Rename category'}
              </Dialog.Title>
              <Dialog.Close
                type="button"
                aria-label="Close"
                disabled={pending}
                className="grid size-8 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-black"
              >
                <X size={16} />
              </Dialog.Close>
            </header>
            <div className="px-4 py-4">
              <label className="block text-sm font-medium" htmlFor="category-name">
                Category Name
                <input
                  id="category-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                    setError(null)
                  }}
                  maxLength={80}
                  autoFocus
                  aria-invalid={Boolean(error)}
                  className={fieldClass}
                />
              </label>
              {error ? (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <div className="flex justify-end gap-2 border-t px-4 py-3">
              <Button type="button" variant="outline" className="h-9 rounded-md px-3" onClick={onCancel} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" className="h-9 rounded-md px-3" busy={pending}>
                {pending ? 'Saving' : mode === 'create' ? 'Add Category' : 'Save'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
