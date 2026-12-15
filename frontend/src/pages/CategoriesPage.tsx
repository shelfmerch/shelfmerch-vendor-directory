import { notify } from '@/lib/feedback'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { DirectorySelect } from '@/components/ui/DirectorySelect'
import { ApiError } from '@/services/api'
import {
  createCategory,
  listAdminCategories,
  renameCategory,
  updateCategoryStatus,
} from '@/services/categories'
import type { AdminCategory, CategoryStatusFilter } from '@/types/category'
import { Dialog, DropdownMenu } from 'radix-ui'
import { MoreHorizontal, Plus, Search, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'

const fieldClass = 'directory-control mt-1.5 w-full px-3'

type NameDialog =
  | { mode: 'create' }
  | { mode: 'edit'; category: AdminCategory }

type StatusConfirm = {
  category: AdminCategory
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
  const [items, setItems] = useState<AdminCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<CategoryStatusFilter>('all')
  const [reloadKey, setReloadKey] = useState(0)
  const [nameDialog, setNameDialog] = useState<NameDialog | null>(null)
  const [statusConfirm, setStatusConfirm] = useState<StatusConfirm | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const handle = window.setTimeout(() => {
      setLoading(true)
      setError(null)

      listAdminCategories({ status, search }, controller.signal)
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
          }
        })
    }, 300)

    return () => {
      controller.abort()
      window.clearTimeout(handle)
    }
  }, [search, status, reloadKey])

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

  const filtered = Boolean(search.trim()) || status !== 'all'

  return (
    <section>
      <header className="page-heading">
        <div>
          <h1>Categories</h1>
          <p className="mt-1 text-sm font-normal text-neutral-500">
            Organize your vendors by product category.
          </p>
        </div>
        <Button type="button" className="h-9 rounded-md px-3" onClick={() => setNameDialog({ mode: 'create' })}>
          <Plus /> Add Category
        </Button>
      </header>

      <div className="panel">
        <div className="vendor-toolbar">
          <label className="vendor-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search categories"
              aria-label="Search categories"
              maxLength={80}
            />
          </label>
          <DirectorySelect
            label="Filter categories by status"
            className="category-status min-w-36 shrink-0"
            value={status}
            options={{ all: 'All', active: 'Active', inactive: 'Inactive' }}
            onChange={setStatus}
          />
        </div>

        {error ? (
          <p role="alert" className="px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr>
                <th>Category name</th>
                <th>Vendors</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td className="text-neutral-500" colSpan={4}>
                    Loading categories
                  </td>
                </tr>
              ) : null}
              {!loading && !error && items.length === 0 ? (
                <tr>
                  <td className="text-neutral-500" colSpan={4}>
                    {filtered ? 'No matching categories found' : 'No categories yet'}
                  </td>
                </tr>
              ) : null}
              {items.map((category) => (
                <tr key={category.id}>
                  <td data-label="Category" className="font-medium">
                    {category.name}
                  </td>
                  <td data-label="Vendors">
                    <Link
                      to={`/vendors?categoryId=${category.id}`}
                      aria-label={`${category.vendorCount} ${category.vendorCount === 1 ? 'vendor' : 'vendors'} in ${category.name}`}
                    >
                      {category.vendorCount}
                    </Link>
                  </td>
                  <td data-label="Status">
                    <span className="state" data-status={category.isActive ? 'active' : 'inactive'}>
                      {category.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td data-label="Actions">
                    <CategoryActions
                      category={category}
                      onRename={() => setNameDialog({ mode: 'edit', category })}
                      onStatus={() =>
                        setStatusConfirm({ category, isActive: !category.isActive })
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {nameDialog ? (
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

      {statusConfirm ? (
        <ConfirmDialog
          title={statusConfirm.isActive ? 'Activate category' : 'Deactivate category'}
          body={
            statusConfirm.isActive
              ? `${statusConfirm.category.name} will be available when adding or editing vendors.`
              : `Deactivating ${statusConfirm.category.name} hides it from new vendor selections. Vendors already assigned to it stay associated with this category.`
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

function CategoryActions({
  category,
  onRename,
  onStatus,
}: {
  category: AdminCategory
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
