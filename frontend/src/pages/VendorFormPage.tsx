import { VendorForm } from '@/components/vendors/VendorForm'
import { Button } from '@/components/ui/button'
import { useCategories, useVendor } from '@/hooks/useVendors'
import { ChevronLeft } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'

export function VendorFormPage({ mode }: { mode: 'create' | 'edit' }) {
  const { id } = useParams()
  const categories = useCategories()
  const details = useVendor(mode === 'edit' ? (id ?? null) : null)
  const title = mode === 'create' ? 'Add Supplier' : 'Edit Supplier'
  const [dirty, setDirty] = useState(false)
  const onDirtyChange = useCallback((next: boolean) => setDirty(next), [])
  const backTo = mode === 'edit' && id ? `/vendors?vendor=${id}` : '/vendors'
  const confirmLeave = (event: { preventDefault: () => void }) => {
    if (dirty && !window.confirm('Leave this form? Your unsaved changes will be lost.')) {
      event.preventDefault()
    }
  }

  return (
    <section className="vendor-form-page">
      <header className="form-bar">
        <Link to={backTo} aria-label="Back" onClick={confirmLeave}>
          <ChevronLeft aria-hidden="true" />
        </Link>
        <h1>{title}</h1>
      </header>
      <header className="page-heading">
        <div>
          <h1>{title}</h1>
          <p className="page-subtitle mt-1 text-sm font-normal text-neutral-500">
            {mode === 'create'
              ? 'Add a supplier that every ShelfMerch employee can use.'
              : 'Update the shared supplier record. Status is changed separately.'}
          </p>
        </div>
      </header>

      {mode === 'edit' && details.loading ? (
        <div className="grid gap-3">
          <div className="h-40 animate-pulse rounded-lg bg-neutral-100" />
          <div className="h-40 animate-pulse rounded-lg bg-neutral-100" />
        </div>
      ) : null}

      {mode === 'edit' && details.error ? (
        <div className="panel">
          <div className="empty">
            <p role="alert">{details.error}</p>
            <Button type="button" variant="outline" asChild>
              <Link to="/vendors">Back to suppliers</Link>
            </Button>
          </div>
        </div>
      ) : null}

      {mode === 'create' || details.vendor ? (
        <VendorForm
          mode={mode}
          vendor={details.vendor}
          categories={categories?.value?.data ?? []}
          categoryError={
            categories?.failed ? 'Unable to load categories. Refresh and try again.' : null
          }
          onDirtyChange={onDirtyChange}
        />
      ) : null}
    </section>
  )
}
