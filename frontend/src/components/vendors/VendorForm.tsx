import { queueDocuments, uploadQueuedDocuments, type QueuedDocument } from '@/lib/document-files'
import { DocumentPicker } from '@/components/vendors/DocumentPicker'
import { useAuth } from '@/hooks/useAuth'
import { notify } from '@/lib/feedback'
import { CategoryChip } from '@/components/vendors/CategoryChip'
import { SearchableSelect } from '@/components/vendors/SearchableSelect'
import { MultiCheckSelect } from '@/components/vendors/MultiCheckSelect'
import { Button } from '@/components/ui/button'
import { FloatingInput, FloatingTextarea } from '@/components/ui/FloatingField'
import { countryNames } from '@/lib/countries'
import {
  applyServerFieldErrors,
  createVendorPayload,
  emptyVendorForm,
  updateVendorPayload,
  validateVendorForm,
  valuesFromVendor,
  type VendorFormValues,
} from '@/lib/vendor-form'
import { ApiError } from '@/services/api'
import { createVendor, revealBankDetails, updateVendor } from '@/services/vendors'
import type { DuplicateWarning, Vendor, VendorCategory } from '@/types/vendor'
import { Building2, ChevronDown, CircleDot, FileText, Landmark, MapPin, Package, UserRound, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'

type Props = {
  mode: 'create' | 'edit'
  vendor?: Vendor
  categories: VendorCategory[]
  categoryError?: string | null
  onDirtyChange?: (dirty: boolean) => void
}

export function VendorForm({ mode, vendor, categories, categoryError, onDirtyChange }: Props) {
  const navigate = useNavigate()
  const { employee } = useAuth()
  const isAdmin = employee?.role === 'admin'
  const saving = useRef(false)
  const [values, setValues] = useState<VendorFormValues>(() =>
    vendor ? valuesFromVendor(vendor) : emptyVendorForm(),
  )
  const [baseline, setBaseline] = useState(() => JSON.stringify(values))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [bankOpen, setBankOpen] = useState(() => vendor?.bankDetailsState === 'locked')
  const [bankSource, setBankSource] = useState<string | null>(null)
  const [bankLoading, setBankLoading] = useState(false)
  const [documents, setDocuments] = useState<QueuedDocument[]>([])
  const [documentError, setDocumentError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const dirty = JSON.stringify(values) !== baseline || documents.length > 0
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])
  useEffect(() => {
    if (!dirty || pending) return
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [dirty, pending])
  const countries = useMemo(
    () =>
      values.country && !countryNames.includes(values.country)
        ? [values.country, ...countryNames]
        : countryNames,
    [values.country],
  )
  const categoryOptions = useMemo(() => {
    const assigned = new Map(categories.map((category) => [category.id, category]))

    for (const category of vendor?.categories ?? []) {
      if (!assigned.has(category.id)) {
        assigned.set(category.id, { ...category, isActive: false })
      }
    }

    return [...assigned.values()]
      .sort((left, right) => left.name.localeCompare(right.name, 'en'))
      .map((category) => ({
        value: category.id,
        label: category.name,
        hint: category.isActive === false ? 'Inactive' : undefined,
      }))
  }, [categories, vendor])

  const setField = <K extends keyof VendorFormValues>(key: K, value: VendorFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  const cancelTo = vendor ? `/vendors?vendor=${vendor.id}` : '/vendors'

  const submit = async (event: FormEvent) => {
    event.preventDefault()

    if (saving.current) {
      return
    }

    const nextErrors = validateVendorForm(values)
    setErrors(nextErrors)
    setFormError(null)

    if (Object.keys(nextErrors).length > 0) {
      notify('Check the highlighted supplier details.', 'error')
      return
    }

    const includeBank =
      isAdmin &&
      vendor?.bankDetailsState !== 'locked' &&
      (vendor?.bankDetailsState !== 'available' || bankSource !== null)
    const payload = vendor
      ? updateVendorPayload(
          { ...vendor, bankDetails: bankSource ?? vendor.bankDetails },
          values,
          includeBank,
        )
      : createVendorPayload(values, isAdmin)

    if (vendor && Object.keys(payload).length === 0 && documents.length === 0) {
      notify('No changes to save.', 'info')
      return
    }

    saving.current = true
    setPending(true)
    let redirecting = false

    try {
      let savedId = vendor?.id ?? ''
      let duplicates: DuplicateWarning[] = []
      let notice = vendor ? 'Supplier updated' : 'Supplier saved'

      if (!vendor || Object.keys(payload).length > 0) {
        const result = vendor ? await updateVendor(vendor.id, payload) : await createVendor(payload)
        savedId = result.data.id
        duplicates = result.warnings?.duplicates ?? []
      }

      if (documents.length > 0) {
        const outcome = await uploadQueuedDocuments(savedId, documents, () => undefined, new AbortController().signal)

        if (outcome.failed > 0) {
          notice = `Supplier saved. ${outcome.failed} ${outcome.failed === 1 ? 'document' : 'documents'} could not be uploaded. Retry from the supplier details.`
        }
      }

      notify(duplicates.length ? 'Supplier saved. Check possible duplicates.' : notice)
      await navigate(`/vendors?vendor=${savedId}`, {
        state: {
          notice,
          duplicates,
          savedId,
        },
      })
    } catch (error) {
      if (error instanceof ApiError && error.redirecting) {
        redirecting = true
        return
      }

      if (error instanceof ApiError) {
        const fields = applyServerFieldErrors(error)
        setErrors(fields)
        setFormError(Object.keys(fields).length > 0 ? null : error.message)
      } else {
        setFormError('Unable to reach the server. Check your connection and try again.')
      }
    } finally {
      if (!redirecting) {
        saving.current = false
        setPending(false)
      }
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="grid gap-4" noValidate>
      {formError ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-white px-4 py-3 text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      <section className="panel">
        <SectionHeading icon={Building2}>Company information</SectionHeading>
        <div className="grid gap-4 p-5 min-[801px]:grid-cols-2">
          <FloatingInput
            id="vendor-name"
            label="Company Name"
            required
            value={values.companyName}
            onChange={(event) => setField('companyName', event.target.value)}
            error={errors.companyName}
            autoComplete="organization"
          />
          <FloatingInput
            id="vendor-tax"
            label="GST / Tax Registration Number"
            value={values.taxRegistrationNumber}
            onChange={(event) => setField('taxRegistrationNumber', event.target.value)}
            error={errors.taxRegistrationNumber}
          />
        </div>
      </section>

      <section className="panel">
        <SectionHeading icon={UserRound}>Contact information</SectionHeading>
        <div className="grid gap-4 p-5 min-[801px]:grid-cols-2">
          <FloatingInput
            id="vendor-contact"
            label="Contact Person / Owner"
            value={values.contactPerson}
            onChange={(event) => setField('contactPerson', event.target.value)}
            error={errors.contactPerson}
            autoComplete="name"
          />
          <FloatingInput
            id="vendor-mobile"
            label="Mobile Number"
            value={values.mobileNumber}
            onChange={(event) => setField('mobileNumber', event.target.value)}
            error={errors.mobileNumber}
            inputMode="tel"
            autoComplete="tel"
          />
          <FloatingInput
            id="vendor-alternate-contact"
            label="Alternative Contact Person"
            value={values.alternateContactPerson}
            onChange={(event) => setField('alternateContactPerson', event.target.value)}
            error={errors.alternateContactPerson}
            autoComplete="name"
          />
          <FloatingInput
            id="vendor-alternate-mobile"
            label="Alternative Mobile Number"
            value={values.alternateMobileNumber}
            onChange={(event) => setField('alternateMobileNumber', event.target.value)}
            error={errors.alternateMobileNumber}
            inputMode="tel"
            autoComplete="tel"
          />
          <FloatingInput
            id="vendor-email"
            label="Email Address"
            type="email"
            value={values.email}
            onChange={(event) => setField('email', event.target.value)}
            error={errors.email}
            autoComplete="email"
          />
        </div>
      </section>

      <section className="panel">
        <SectionHeading icon={MapPin}>Location</SectionHeading>
        <div className="grid gap-4 p-5 min-[801px]:grid-cols-2">
          <SearchableSelect
            id="vendor-country"
            label="Country"
            value={values.country}
            options={countries}
            placeholder="Country"
            emptyLabel="No country"
            invalid={Boolean(errors.country)}
            error={errors.country}
            onChange={(country) => setField('country', country)}
          />
          <FloatingInput
            id="vendor-state"
            label="State / Province"
            value={values.state}
            onChange={(event) => setField('state', event.target.value)}
            error={errors.state}
            autoComplete="address-level1"
          />
          <FloatingInput
            id="vendor-city"
            label="City"
            value={values.city}
            onChange={(event) => setField('city', event.target.value)}
            error={errors.city}
            autoComplete="address-level2"
          />
          <FloatingTextarea
            id="vendor-address"
            label="Address"
            value={values.address}
            onChange={(event) => setField('address', event.target.value)}
            error={errors.address}
            className="min-[801px]:col-span-2"
            autoComplete="street-address"
          />
        </div>
      </section>

      <section className="panel">
        <SectionHeading icon={Package}>Product information</SectionHeading>
        <div className="grid gap-4 p-5 min-[801px]:grid-cols-2">
          <div className="min-[801px]:col-span-2">
            <MultiCheckSelect
              id="vendor-categories"
              label="Product Categories"
              required
              values={values.categoryIds}
              options={categoryOptions}
              placeholder="Product Categories"
              invalid={Boolean(errors.categoryIds || categoryError)}
              error={errors.categoryIds || categoryError}
              onChange={(categoryIds) => setField('categoryIds', categoryIds)}
            />
            {values.categoryIds.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {values.categoryIds.map((categoryId) => {
                  const selected = categoryOptions.find((option) => option.value === categoryId)

                  return selected ? (
                    <CategoryChip key={categoryId} categoryId={categoryId} name={selected.label} />
                  ) : null
                })}
              </div>
            ) : null}
          </div>
          <FloatingTextarea
            id="vendor-products"
            label="Products Offered"
            value={values.productsOffered}
            onChange={(event) => setField('productsOffered', event.target.value)}
            error={errors.productsOffered}
            className="min-[801px]:col-span-2"
          />
          <FloatingInput
            id="vendor-product-link"
            label="Product / Catalog Link"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            value={values.productLink}
            onChange={(event) => setField('productLink', event.target.value)}
            error={errors.productLink}
          />
          <FloatingInput
            id="vendor-moq"
            label="MOQ"
            value={values.moq}
            onChange={(event) => setField('moq', event.target.value)}
            error={errors.moq}
          />
        </div>
      </section>

      {isAdmin ? (
        <Fold
          icon={Landmark}
          title="Bank Details"
          open={bankOpen || Boolean(errors.bankDetails)}
          onToggle={() => {
            setBankOpen((open) => {
              if (!open && vendor?.bankDetailsState === 'available' && bankSource === null) {
                setBankLoading(true)
                void revealBankDetails(vendor.id)
                  .then((body) => {
                    const text = body.data.bankDetails ?? ''
                    setBankSource(text)
                    setBaseline((current) => {
                      const previous = JSON.parse(current) as VendorFormValues
                      return previous.bankDetails ? current : JSON.stringify({ ...previous, bankDetails: text })
                    })
                    setValues((current) => ({ ...current, bankDetails: text }))
                  })
                  .catch((caught: unknown) => {
                    notify(
                      caught instanceof ApiError ? caught.message : 'Unable to load bank details.',
                      'error',
                    )
                  })
                  .finally(() => setBankLoading(false))
              }

              return !open
            })
          }}
        >
          <p className="mb-3 text-sm text-neutral-500">
            Financial information is restricted to administrators.
          </p>
          {vendor?.bankDetailsState === 'locked' ? (
            <p className="text-sm text-neutral-600">
              Bank details are stored. Add the encryption key before viewing or changing them.
            </p>
          ) : (
            <FloatingTextarea
              id="vendor-bank"
              label="Bank Details"
              value={values.bankDetails}
              onChange={(event) => setField('bankDetails', event.target.value)}
              error={errors.bankDetails}
              disabled={bankLoading}
              aria-busy={bankLoading || undefined}
            />
          )}
        </Fold>
      ) : null}

      <section className="panel">
        <SectionHeading icon={CircleDot}>Supplier status</SectionHeading>
        <p className="px-5 py-4 text-sm text-neutral-600">
          {mode === 'create'
            ? 'New suppliers are saved as active. Status is not part of this form.'
            : 'Status stays as it is. Activate or deactivate the supplier from its details panel.'}
        </p>
      </section>

      <section className="panel">
        <SectionHeading icon={FileText}>Catalogs & Documents</SectionHeading>
        <div className="px-5 py-4">
          <DocumentPicker
            items={documents}
            error={documentError}
            note="Optional. You can upload documents later."
            onAdd={(files) => {
              const next = queueDocuments(files)
              setDocumentError(next.errors[0] ?? null)
              setDocuments((current) => [...current, ...next.queued])
            }}
            onRemove={(key) => setDocuments((current) => current.filter((entry) => entry.key !== key))}
            onTypeChange={(key, documentType) =>
              setDocuments((current) => current.map((entry) => (entry.key === key ? { ...entry, documentType } : entry)))
            }
          />
        </div>
      </section>

      <div className="form-actions flex flex-col-reverse gap-2 min-[801px]:flex-row min-[801px]:justify-end">
        <Button type="button" variant="outline" className="h-9 rounded-md px-3" asChild>
          <Link
            to={cancelTo}
            onClick={(event) => {
              if (dirty && !window.confirm('Leave this form? Your unsaved changes will be lost.')) {
                event.preventDefault()
              }
            }}
          >
            Cancel
          </Link>
        </Button>
        <Button type="submit" className="h-9 rounded-md px-3" busy={pending}>
          {pending ? (
            'Saving'
          ) : mode === 'create' ? (
            'Save Supplier'
          ) : (
            <>
              <span className="save-label-desktop">Save changes</span>
              <span className="save-label-mobile">Save Supplier</span>
            </>
          )}
        </Button>
      </div>
    </form>
  )
}

function SectionHeading({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <header className="form-section-heading">
      <h2>
        <Icon aria-hidden="true" />
        {children}
      </h2>
    </header>
  )
}

function Fold({
  icon: Icon,
  title,
  open,
  onToggle,
  children,
}: {
  icon: LucideIcon
  title: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section className="panel">
      <header className="form-section-heading">
        <button type="button" onClick={onToggle} aria-expanded={open}>
          <h2>
            <Icon aria-hidden="true" />
            {title}
          </h2>
          <ChevronDown aria-hidden="true" className={open ? 'rotate-180' : undefined} />
        </button>
      </header>
      {open ? <div className="px-5 py-4">{children}</div> : null}
    </section>
  )
}
