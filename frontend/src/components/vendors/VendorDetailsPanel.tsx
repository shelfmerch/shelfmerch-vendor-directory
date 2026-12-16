import { CategoryChip } from '@/components/vendors/CategoryChip'
import { VendorDocuments } from '@/components/vendors/VendorDocuments'
import { notify } from '@/lib/feedback'
import { contactLinks } from '@/lib/phone'
import { ApiError } from '@/services/api'
import { revealBankDetails } from '@/services/vendors'
import { Button } from '@/components/ui/button'
import type { Vendor } from '@/types/vendor'
import { Check, CircleCheck, CircleSlash, Copy, ExternalLink, Mail, MessageCircle, Pencil, Phone, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'

type Props = {
  vendor?: Vendor
  loading: boolean
  error: string | null
  isAdmin: boolean
  onClose: () => void
  onStatus: () => void
}

const present = (value: string | null | undefined): value is string => Boolean(value && value.trim().length > 0)

const safeHref = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

const formatWhen = (value: string) => {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '—'
  }

  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    date,
  )
}

export function VendorDetailsPanel({ vendor, loading, error, isAdmin, onClose, onStatus }: Props) {
  const [feedback, setFeedback] = useState<string | null>(null)
  const [bankFor, setBankFor] = useState<string | null>(null)
  const [bankText, setBankText] = useState<string | null>(null)
  const [bankError, setBankError] = useState<string | null>(null)
  const [revealing, setRevealing] = useState(false)
  const bankVisible = bankFor === vendor?.id && bankText !== null
  const links = contactLinks(vendor?.mobileNumber)
  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(null), 1800)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const toggleBank = async () => {
    if (!vendor) return

    if (bankVisible) {
      setBankFor(null)
      setBankText(null)
      setBankError(null)
      return
    }

    setRevealing(true)
    setBankError(null)

    try {
      const body = await revealBankDetails(vendor.id)
      setBankText(body.data.bankDetails)
      setBankFor(vendor.id)
    } catch (caught) {
      setBankFor(null)
      setBankText(null)
      setBankError(caught instanceof ApiError ? caught.message : 'Unable to reveal bank details.')
    } finally {
      setRevealing(false)
    }
  }

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      notify(`${label} copied`)
      setFeedback(label)
    } catch {
      notify('Copy failed', 'error')
      setFeedback(null)
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/25" />
        <Dialog.Content
          aria-describedby={undefined}
          className="vendor-drawer fixed z-50 flex h-full min-h-0 flex-col overflow-hidden bg-white outline-none"
        >
          <header className="flex shrink-0 items-start justify-between gap-3 border-b px-6 py-5">
            <div className="min-w-0">
              <Dialog.Title
                className="truncate text-xl font-semibold tracking-[-0.03em]"
                title={vendor?.companyName}
              >
                {vendor?.companyName ?? (loading ? 'Loading supplier' : 'Supplier')}
              </Dialog.Title>
              {vendor ? (
                <p className="mt-2">
                  <span className="state" data-status={vendor.status}>
                    {vendor.status}
                  </span>
                </p>
              ) : null}
            </div>
            <Dialog.Close
              type="button"
              aria-label="Close"
              className="grid size-9 shrink-0 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100"
            >
              <X size={18} />
            </Dialog.Close>
          </header>

          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-6 py-5">
            {loading ? <p className="text-sm text-neutral-500">Loading supplier details</p> : null}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            {vendor ? (
              <>
                <div className="mb-4 flex flex-wrap gap-2">
                  {vendor.categories.map((category) => (
                    <CategoryChip key={category.id} categoryId={category.id} name={category.name} />
                  ))}
                </div>
                <div className="mb-4 flex flex-wrap gap-2">
                  {links.call ? (
                    <QuickLink href={links.call} icon={<Phone size={14} />}>
                      Call
                    </QuickLink>
                  ) : null}
                  {links.whatsapp ? (
                    <QuickLink href={links.whatsapp} icon={<MessageCircle size={14} />} external>
                      WhatsApp
                    </QuickLink>
                  ) : null}
                  {present(vendor.email) ? (
                    <QuickLink href={`mailto:${vendor.email}`} icon={<Mail size={14} />}>
                      Email
                    </QuickLink>
                  ) : null}
                  {present(vendor.productLink) && safeHref(vendor.productLink) ? (
                    <QuickLink href={safeHref(vendor.productLink) ?? ''} icon={<ExternalLink size={14} />} external>
                      Product link
                    </QuickLink>
                  ) : null}
                </div>
                {present(vendor.taxRegistrationNumber) ? (
                  <InfoSection title="Company">
                    <FieldValue
                      label="GST / Tax number"
                      value={vendor.taxRegistrationNumber}
                      truncate
                      onCopy={copy}
                      copied={feedback === 'GST / Tax number'}
                    />
                  </InfoSection>
                ) : null}
                {present(vendor.contactPerson) ||
                present(vendor.mobileNumber) ||
                present(vendor.alternateContactPerson) ||
                present(vendor.alternateMobileNumber) ||
                present(vendor.email) ? (
                  <InfoSection title="Contact">
                    {present(vendor.contactPerson) ? (
                      <FieldValue label="Contact person" value={vendor.contactPerson} />
                    ) : null}
                    {present(vendor.mobileNumber) ? (
                      <FieldValue
                        label="Mobile"
                        value={vendor.mobileNumber}
                        onCopy={copy}
                        copied={feedback === 'Mobile'}
                      />
                    ) : null}
                    {present(vendor.alternateContactPerson) ? (
                      <FieldValue
                        label="Alternative contact person"
                        value={vendor.alternateContactPerson}
                      />
                    ) : null}
                    {present(vendor.alternateMobileNumber) ? (
                      <FieldValue
                        label="Alternative mobile"
                        value={vendor.alternateMobileNumber}
                        onCopy={copy}
                        copied={feedback === 'Alternative mobile'}
                      />
                    ) : null}
                    {present(vendor.email) ? (
                      <FieldValue
                        label="Email"
                        value={vendor.email}
                        href={`mailto:${vendor.email}`}
                        truncate
                        onCopy={copy}
                        copied={feedback === 'Email'}
                      />
                    ) : null}
                  </InfoSection>
                ) : null}
                {present(vendor.country) || present(vendor.state) || present(vendor.city) || present(vendor.address) ? (
                  <InfoSection title="Location">
                    {present(vendor.country) ? <FieldValue label="Country" value={vendor.country} /> : null}
                    {present(vendor.state) ? <FieldValue label="State" value={vendor.state} /> : null}
                    {present(vendor.city) ? <FieldValue label="City" value={vendor.city} /> : null}
                    {present(vendor.address) ? <FieldValue label="Address" value={vendor.address} /> : null}
                  </InfoSection>
                ) : null}
                {present(vendor.productsOffered) || present(vendor.productLink) || present(vendor.moq) ? (
                  <InfoSection title="Products">
                    {present(vendor.productsOffered) ? (
                      <FieldValue label="Offered" value={vendor.productsOffered} />
                    ) : null}
                    {present(vendor.productLink) && safeHref(vendor.productLink) ? (
                      <FieldValue
                        label="Catalog link"
                        value={vendor.productLink}
                        href={safeHref(vendor.productLink) ?? undefined}
                        truncate
                      />
                    ) : null}
                    {present(vendor.moq) ? <FieldValue label="MOQ" value={vendor.moq} /> : null}
                  </InfoSection>
                ) : null}
                {vendor.bankDetailsState && vendor.bankDetailsState !== 'empty' ? (
                  <InfoSection title="Bank details">
                    <dt className="text-neutral-500">Details</dt>
                    <dd className="min-w-0 break-words [overflow-wrap:anywhere]">
                      {vendor.bankDetailsState === 'locked'
                        ? 'Stored. They can be shown after encryption is configured.'
                        : bankVisible
                          ? bankText
                          : 'Hidden'}
                      {bankError ? <span className="mt-1 block text-destructive">{bankError}</span> : null}
                      {vendor.bankDetailsState === 'available' ? (
                        <button
                          type="button"
                          className="ml-2 text-xs font-medium underline disabled:opacity-60"
                          disabled={revealing}
                          onClick={() => void toggleBank()}
                        >
                          {revealing ? 'Revealing' : bankVisible ? 'Hide' : 'Reveal'}
                        </button>
                      ) : null}
                    </dd>
                  </InfoSection>
                ) : null}
                <section className="mt-6 border-t pt-5">
                  <VendorDocuments vendorId={vendor.id} isAdmin={isAdmin} />
                </section>
                <InfoSection title="Record">
                  <FieldValue label="Added by" value={vendor.createdBy?.name ?? '—'} />
                  <FieldValue label="Last updated by" value={vendor.updatedBy?.name ?? '—'} />
                  <FieldValue label="Created" value={formatWhen(vendor.createdAt)} />
                  <FieldValue label="Last updated" value={formatWhen(vendor.updatedAt)} />
                </InfoSection>
              </>
            ) : null}
          </div>

          {isAdmin && vendor ? (
            <footer className="flex shrink-0 gap-3 border-t px-6 py-5">
              <Button
                type="button"
                variant="outline"
                onClick={onStatus}
                className={`h-10 gap-2 rounded-lg bg-white px-3 max-[360px]:px-2 max-[360px]:text-xs ${vendor.status === 'active' ? 'border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800'}`}
              >
                {vendor.status === 'active' ? (
                  <>
                    <CircleSlash /> Deactivate
                  </>
                ) : (
                  <>
                    <CircleCheck /> Activate
                  </>
                )}
              </Button>
              <Button className="h-10 flex-1 gap-2 rounded-lg max-[360px]:text-xs" asChild>
                <Link to={`/vendors/${vendor.id}/edit`}>
                  <Pencil /> Edit Supplier
                </Link>
              </Button>
            </footer>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function QuickLink({
  href,
  icon,
  external,
  children,
}: {
  href: string
  icon: ReactNode
  external?: boolean
  children: ReactNode
}) {
  return (
    <a
      href={href}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium hover:border-black"
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {icon}
      {children}
    </a>
  )
}

function InfoSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 border-t pt-5">
      <h3 className="mb-3 text-xs font-semibold tracking-[0.06em] text-neutral-500 uppercase">{title}</h3>
      <dl className="detail-grid grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-3 text-sm">{children}</dl>
    </section>
  )
}

function FieldValue({
  label,
  value,
  href,
  truncate,
  onCopy,
  copied,
}: {
  label: string
  value: string
  href?: string
  truncate?: boolean
  onCopy?: (label: string, value: string) => void
  copied?: boolean
}) {
  const textClass = truncate ? 'block min-w-0 truncate' : 'min-w-0 break-words [overflow-wrap:anywhere]'
  const external = href?.startsWith('http')

  return (
    <>
      <dt className="pt-1 text-neutral-500">{label}</dt>
      <dd className="flex min-w-0 items-start gap-1">
        {href ? (
          <a
            href={href}
            className={`${textClass} flex-1 pt-1 hover:underline`}
            title={value}
            {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {value}
          </a>
        ) : (
          <span className={`${textClass} flex-1 pt-1`} title={value}>
            {value}
          </span>
        )}
        {onCopy ? (
          <button
            type="button"
            aria-label={`Copy ${label}`}
            title={value}
            className="grid size-8 shrink-0 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2"
            onClick={() => onCopy(label, value)}
          >
            {copied ? <Check size={16} className="text-emerald-700" /> : <Copy size={15} />}
          </button>
        ) : (
          <span className="w-8 shrink-0" aria-hidden="true" />
        )}
      </dd>
    </>
  )
}
