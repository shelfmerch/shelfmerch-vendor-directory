import { DirectorySelect } from '@/components/ui/DirectorySelect'
import {
  formatFileSize,
  queueDocuments,
  uploadQueuedDocuments,
  type QueuedDocument,
} from '@/lib/document-files'
import { useAuth } from '@/hooks/useAuth'
import { notify } from '@/lib/feedback'
import { SearchableSelect } from '@/components/vendors/SearchableSelect'
import { MultiCheckSelect } from '@/components/vendors/MultiCheckSelect'
import { Button } from '@/components/ui/button'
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
import { createVendor, updateVendor } from '@/services/vendors'
import { documentTypeLabels, documentTypes, type DocumentType } from '@/types/document'
import type { DuplicateWarning, Vendor, VendorCategory } from '@/types/vendor'
import { ChevronDown } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'

const fieldClass = 'directory-control mt-1.5 w-full px-3'

type Props = {
  mode: 'create' | 'edit'
  vendor?: Vendor
  categories: VendorCategory[]
  categoryError?: string | null
}

export function VendorForm({ mode, vendor, categories, categoryError }: Props) {
  const navigate = useNavigate()
  const { employee } = useAuth()
  const isAdmin = employee?.role === 'admin'
  const saving = useRef(false)
  const [values, setValues] = useState<VendorFormValues>(() =>
    vendor ? valuesFromVendor(vendor) : emptyVendorForm(),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [additionalOpen, setAdditionalOpen] = useState(
    () => Boolean(vendor?.alternateContactPerson || vendor?.alternateMobileNumber),
  )
  const [communicationOpen, setCommunicationOpen] = useState(
    () => Boolean(vendor?.groupName || vendor?.groupLink),
  )
  const [bankOpen, setBankOpen] = useState(
    () => Boolean(vendor?.bankDetails || vendor?.bankDetailsState === 'locked'),
  )
  const [documents, setDocuments] = useState<QueuedDocument[]>([])
  const [documentError, setDocumentError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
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
      notify('Check the highlighted vendor details.', 'error')
      return
    }

    const payload = vendor
      ? updateVendorPayload(vendor, values, isAdmin)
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
      let notice = vendor ? 'Vendor updated' : 'Vendor saved'

      if (!vendor || Object.keys(payload).length > 0) {
        const result = vendor ? await updateVendor(vendor.id, payload) : await createVendor(payload)
        savedId = result.data.id
        duplicates = result.warnings?.duplicates ?? []
      }

      if (documents.length > 0) {
        const outcome = await uploadQueuedDocuments(savedId, documents, () => undefined, new AbortController().signal)

        if (outcome.failed > 0) {
          notice = `Vendor saved. ${outcome.failed} ${outcome.failed === 1 ? 'document' : 'documents'} could not be uploaded. Retry from the vendor details.`
        }
      }

      notify(duplicates.length ? 'Vendor saved. Check possible duplicates.' : notice)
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
        <header>
          <h2>Company information</h2>
        </header>
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Company Name" htmlFor="vendor-name" required error={errors.companyName}>
            <input
              id="vendor-name"
              value={values.companyName}
              onChange={(event) => setField('companyName', event.target.value)}
              className={fieldClass}
              aria-invalid={Boolean(errors.companyName)}
              required
            />
          </Field>
          <Field label="GST / Tax Registration Number" htmlFor="vendor-tax" error={errors.taxRegistrationNumber}>
            <input
              id="vendor-tax"
              value={values.taxRegistrationNumber}
              onChange={(event) => setField('taxRegistrationNumber', event.target.value)}
              className={fieldClass}
              aria-invalid={Boolean(errors.taxRegistrationNumber)}
            />
          </Field>
        </div>
      </section>

      <section className="panel">
        <header>
          <h2>Contact information</h2>
        </header>
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Contact Person / Owner" htmlFor="vendor-contact" error={errors.contactPerson}>
            <input
              id="vendor-contact"
              value={values.contactPerson}
              onChange={(event) => setField('contactPerson', event.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Mobile Number" htmlFor="vendor-mobile" error={errors.mobileNumber}>
            <input
              id="vendor-mobile"
              value={values.mobileNumber}
              onChange={(event) => setField('mobileNumber', event.target.value)}
              placeholder="+1 202 555 0199, +44 20 7946 0958"
              inputMode="tel"
              autoComplete="tel"
              className={fieldClass}
              aria-invalid={Boolean(errors.mobileNumber)}
            />
          </Field>
          <Field label="WhatsApp Number" htmlFor="vendor-whatsapp" error={errors.whatsappNumber}>
            <input
              id="vendor-whatsapp"
              value={values.whatsappSame ? values.mobileNumber : values.whatsappNumber}
              onChange={(event) => setField('whatsappNumber', event.target.value)}
              placeholder="+1 202 555 0199"
              inputMode="tel"
              className={fieldClass}
              disabled={values.whatsappSame}
              aria-invalid={Boolean(errors.whatsappNumber)}
            />
            <label className="mt-2 flex items-center gap-2 text-sm font-normal text-neutral-700">
              <input
                type="checkbox"
                className="size-4 accent-neutral-900"
                checked={values.whatsappSame}
                onChange={(event) => setField('whatsappSame', event.target.checked)}
              />
              Same as mobile number
            </label>
          </Field>
          <Field label="Email Address" htmlFor="vendor-email" error={errors.email}>
            <input
              id="vendor-email"
              type="email"
              value={values.email}
              onChange={(event) => setField('email', event.target.value)}
              autoComplete="email"
              className={fieldClass}
              aria-invalid={Boolean(errors.email)}
            />
          </Field>
        </div>
      </section>

      <section className="panel">
        <header>
          <h2>Location</h2>
        </header>
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Country" htmlFor="vendor-country" error={errors.country}>
            <div className="mt-1.5">
              <SearchableSelect
                id="vendor-country"
                value={values.country}
                options={countries}
                placeholder="Select a country"
                emptyLabel="No country"
                invalid={Boolean(errors.country)}
                onChange={(country) => setField('country', country)}
              />
            </div>
          </Field>
          <Field label="State / Province" htmlFor="vendor-state" error={errors.state}>
            <input
              id="vendor-state"
              value={values.state}
              onChange={(event) => setField('state', event.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="City" htmlFor="vendor-city" error={errors.city}>
            <input
              id="vendor-city"
              value={values.city}
              onChange={(event) => setField('city', event.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Address" htmlFor="vendor-address" error={errors.address} className="sm:col-span-2">
            <textarea
              id="vendor-address"
              value={values.address}
              onChange={(event) => setField('address', event.target.value)}
              className={`${fieldClass} min-h-24 py-2`}
            />
          </Field>
        </div>
      </section>

      <section className="panel">
        <header>
          <h2>Product information</h2>
        </header>
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Product Categories" htmlFor="vendor-categories" required error={errors.categoryIds || categoryError} className="sm:col-span-2">
            <div className="mt-1.5">
              <MultiCheckSelect
                id="vendor-categories"
                values={values.categoryIds}
                options={categoryOptions}
                placeholder="Select categories"
                invalid={Boolean(errors.categoryIds)}
                onChange={(categoryIds) => setField('categoryIds', categoryIds)}
              />
            </div>
          </Field>
          <Field label="Products Offered" htmlFor="vendor-products" error={errors.productsOffered} className="sm:col-span-2">
            <textarea
              id="vendor-products"
              value={values.productsOffered}
              onChange={(event) => setField('productsOffered', event.target.value)}
              placeholder="T-shirts, hoodies, caps, customized apparel..."
              className={`${fieldClass} min-h-20 py-2`}
              aria-invalid={Boolean(errors.productsOffered)}
            />
          </Field>
          <Field label="Product / Catalog Link" htmlFor="vendor-product-link" error={errors.productLink}>
            <input
              id="vendor-product-link"
              value={values.productLink}
              onChange={(event) => setField('productLink', event.target.value)}
              placeholder="https://"
              className={fieldClass}
              aria-invalid={Boolean(errors.productLink)}
            />
          </Field>
          <Field label="MOQ" htmlFor="vendor-moq" error={errors.moq}>
            <input
              id="vendor-moq"
              value={values.moq}
              onChange={(event) => setField('moq', event.target.value)}
              placeholder="50 pieces"
              className={fieldClass}
              aria-invalid={Boolean(errors.moq)}
            />
          </Field>
        </div>
      </section>

      <Fold
        title="Additional Contact"
        open={additionalOpen || Boolean(errors.alternateContactPerson || errors.alternateMobileNumber)}
        onToggle={() => setAdditionalOpen((open) => !open)}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Alternative Contact Person" htmlFor="vendor-alt-contact" error={errors.alternateContactPerson}>
            <input
              id="vendor-alt-contact"
              value={values.alternateContactPerson}
              onChange={(event) => setField('alternateContactPerson', event.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Alternative Mobile Number" htmlFor="vendor-alt-mobile" error={errors.alternateMobileNumber}>
            <input
              id="vendor-alt-mobile"
              value={values.alternateMobileNumber}
              onChange={(event) => setField('alternateMobileNumber', event.target.value)}
              className={fieldClass}
              aria-invalid={Boolean(errors.alternateMobileNumber)}
            />
          </Field>
        </div>
      </Fold>

      <Fold
        title="Communication Details"
        open={communicationOpen || Boolean(errors.groupName || errors.groupLink)}
        onToggle={() => setCommunicationOpen((open) => !open)}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Group Name" htmlFor="vendor-group-name" error={errors.groupName}>
            <input
              id="vendor-group-name"
              value={values.groupName}
              onChange={(event) => setField('groupName', event.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Group Link" htmlFor="vendor-group-link" error={errors.groupLink}>
            <input
              id="vendor-group-link"
              value={values.groupLink}
              onChange={(event) => setField('groupLink', event.target.value)}
              placeholder="https://chat.whatsapp.com/..."
              className={fieldClass}
              aria-invalid={Boolean(errors.groupLink)}
            />
          </Field>
        </div>
      </Fold>

      {isAdmin ? (
        <Fold
          title="Bank Details"
          open={bankOpen || Boolean(errors.bankDetails)}
          onToggle={() => setBankOpen((open) => !open)}
        >
          <p className="mb-3 text-sm text-neutral-500">
            Financial information is restricted to administrators.
          </p>
          {vendor?.bankDetailsState === 'locked' ? (
            <p className="text-sm text-neutral-600">
              Bank details are stored. Add the encryption key before viewing or changing them.
            </p>
          ) : (
            <Field label="Bank Details" htmlFor="vendor-bank" error={errors.bankDetails}>
              <textarea
                id="vendor-bank"
                value={values.bankDetails}
                onChange={(event) => setField('bankDetails', event.target.value)}
                className={`${fieldClass} min-h-24 py-2`}
                aria-invalid={Boolean(errors.bankDetails)}
              />
            </Field>
          )}
        </Fold>
      ) : null}

      <section className="panel">
        <header>
          <h2>Vendor status</h2>
        </header>
        <p className="px-5 py-4 text-sm text-neutral-600">
          {mode === 'create'
            ? 'New vendors are saved as active. Status is not part of this form.'
            : 'Status stays as it is. Activate or deactivate the vendor from its details panel.'}
        </p>
      </section>

      <section className="panel">
        <header>
          <h2>Catalogs and documents</h2>
        </header>
        <div className="grid gap-3 px-5 py-4 text-sm">
          <p className="text-neutral-600">
            Documents are optional. You can save this vendor and add catalogs later.
          </p>
          <label className="inline-flex h-9 w-fit cursor-pointer items-center rounded-md border px-3 font-medium hover:border-black">
            Choose files
            <input
              type="file"
              multiple
              accept=".pdf,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
              className="sr-only"
              onChange={(event) => {
                const next = queueDocuments([...(event.target.files ?? [])])
                setDocumentError(next.errors[0] ?? null)
                setDocuments((current) => [...current, ...next.queued])
                event.target.value = ''
              }}
            />
          </label>
          {documentError ? (
            <p role="alert" className="text-destructive">
              {documentError}
            </p>
          ) : null}
          {documents.length > 0 ? (
            <ul className="grid gap-2">
              {documents.map((item) => (
                <li key={item.key} className="grid gap-2 rounded-lg border px-3 py-2 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{item.file.name}</p>
                    <p className="text-xs text-neutral-500">{formatFileSize(item.file.size)}</p>
                  </div>
                  <DirectorySelect
                    label={`Document type for ${item.file.name}`}
                    value={item.documentType}
                    options={Object.fromEntries(documentTypes.map((type) => [type, documentTypeLabels[type]])) as Record<DocumentType, string>}
                    onChange={(documentType) =>
                      setDocuments((current) =>
                        current.map((entry) => (entry.key === item.key ? { ...entry, documentType } : entry)),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="text-left text-xs font-medium"
                    onClick={() => setDocuments((current) => current.filter((entry) => entry.key !== item.key))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" className="h-9 rounded-md px-3" asChild>
          <Link to={cancelTo}>Cancel</Link>
        </Button>
        <Button type="submit" className="h-9 rounded-md px-3" busy={pending}>
          {pending ? 'Saving' : mode === 'create' ? 'Save Vendor' : 'Save changes'}
        </Button>
      </div>
    </form>
  )
}

function Fold({
  title,
  open,
  onToggle,
  children,
}: {
  title: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section className="panel">
      <header>
        <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={onToggle} aria-expanded={open}>
          <h2>{title}</h2>
          <ChevronDown size={16} className={open ? 'rotate-180' : undefined} />
        </button>
      </header>
      {open ? <div className="px-5 py-4">{children}</div> : null}
    </section>
  )
}

function Field({
  label,
  htmlFor,
  required,
  error,
  className,
  children,
}: {
  label: string
  htmlFor: string
  required?: boolean
  error?: string | null
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="mt-1 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
