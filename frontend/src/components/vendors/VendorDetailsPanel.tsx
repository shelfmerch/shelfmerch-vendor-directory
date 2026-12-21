import { CategoryChip } from '@/components/vendors/CategoryChip'
// Catalogs & Documents hidden on supplier profile; Product / Catalog Link is used instead.
// import { VendorDocuments } from '@/components/vendors/VendorDocuments'
import { notify } from '@/lib/feedback'
import { parseBankDetails } from '@/lib/vendor-form'
import { contactLinks } from '@/lib/phone'
import { ApiError } from '@/services/api'
import { revealBankDetails } from '@/services/vendors'
import { Button } from '@/components/ui/button'
import type { Vendor } from '@/types/vendor'
import {
  Building2,
  Check,
  CircleCheck,
  CircleSlash,
  ClipboardList,
  Copy,
  ExternalLink,
  Landmark,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  StickyNote,
  Tags,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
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
  const [bankText, setBankText] = useState<string | null>(null)
  const [bankError, setBankError] = useState<string | null>(null)
  const [bankLoading, setBankLoading] = useState(false)
  const links = contactLinks(vendor?.mobileNumber)
  const parsedBank = present(bankText) ? parseBankDetails(bankText) : null
  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(null), 1800)
    return () => window.clearTimeout(timer)
  }, [feedback])

  useEffect(() => {
    if (!vendor || vendor.bankDetailsState !== 'available') {
      setBankText(null)
      setBankError(null)
      setBankLoading(false)
      return
    }

    const vendorId = vendor.id
    let cancelled = false
    setBankLoading(true)
    setBankError(null)

    void revealBankDetails(vendorId)
      .then((body) => {
        if (cancelled) return
        setBankText(body.data.bankDetails)
      })
      .catch((caught) => {
        if (cancelled) return
        setBankText(null)
        setBankError(caught instanceof ApiError ? caught.message : 'Unable to load bank details.')
      })
      .finally(() => {
        if (!cancelled) setBankLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [vendor?.id, vendor?.bankDetailsState])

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
          <header className="flex shrink-0 items-center justify-between gap-3 border-b px-6 py-5">
            <Dialog.Title
              className="min-w-0 truncate text-xl font-semibold tracking-[-0.03em]"
              title={vendor?.companyName}
            >
              {vendor?.companyName ?? (loading ? 'Loading supplier' : 'Supplier')}
            </Dialog.Title>
            <div className="flex shrink-0 items-center gap-2">
              {vendor ? (
                <span className="state" data-status={vendor.status}>
                  {vendor.status}
                </span>
              ) : null}
              <Dialog.Close
                type="button"
                aria-label="Close"
                className="grid size-9 shrink-0 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100"
              >
                <X size={18} />
              </Dialog.Close>
            </div>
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
                {vendor.categories.length > 0 ||
                present(vendor.productsOffered) ||
                present(vendor.moq) ||
                present(vendor.additionalNote) ? (
                  <section className="mb-5 space-y-4">
                    {vendor.categories.length > 0 ? (
                      <div>
                        <SectionTitle icon={Tags}>Product Categories</SectionTitle>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {vendor.categories.map((category) => (
                            <CategoryChip
                              key={category.id}
                              categoryId={category.id}
                              name={category.name}
                            />
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {present(vendor.productsOffered) || present(vendor.moq) ? (
                      <div className="flex items-start justify-between gap-4">
                        {present(vendor.productsOffered) ? (
                          <div className="min-w-0 flex-1">
                            <SectionTitle icon={Package}>Products Offered</SectionTitle>
                            <p className="mt-1.5 text-sm text-neutral-700 break-words [overflow-wrap:anywhere]">
                              {vendor.productsOffered}
                            </p>
                          </div>
                        ) : (
                          <div className="min-w-0 flex-1" />
                        )}
                        {present(vendor.moq) ? (
                          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#f0c94d] bg-[#ffe566] px-3 py-1.5 text-xs font-medium text-[#5c4a12]">
                            <Package
                              aria-hidden="true"
                              size={14}
                              strokeWidth={1.75}
                              className="shrink-0"
                            />
                            MOQ: {vendor.moq}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    {present(vendor.additionalNote) ? (
                      <div className="flex items-start gap-2.5 rounded-md border border-[#bfdbfe] bg-[#eff6ff] px-3 py-2.5 text-sm text-[#1e3a8a]">
                        <StickyNote
                          aria-hidden="true"
                          size={16}
                          strokeWidth={1.75}
                          className="mt-0.5 shrink-0 text-[#1d4ed8]"
                        />
                        <p className="min-w-0 break-words [overflow-wrap:anywhere]">
                          <span className="font-semibold">Additional note.</span>{' '}
                          {vendor.additionalNote}
                        </p>
                      </div>
                    ) : null}
                  </section>
                ) : null}
                <div className="mb-4 flex flex-wrap gap-2">
                  {links.call ? (
                    <QuickLink href={links.call} label="Call" icon={<Phone size={16} />} />
                  ) : null}
                  {links.whatsapp ? (
                    <QuickLink
                      href={links.whatsapp}
                      label="WhatsApp"
                      icon={<MessageCircle size={16} />}
                      external
                    />
                  ) : null}
                  {present(vendor.email) ? (
                    <QuickLink
                      href={`mailto:${vendor.email}`}
                      label="Email"
                      icon={<Mail size={16} />}
                    />
                  ) : null}
                  {present(vendor.productLink) && safeHref(vendor.productLink) ? (
                    <QuickLink
                      href={safeHref(vendor.productLink) ?? ''}
                      label="Product link"
                      icon={<ExternalLink size={16} />}
                      external
                    />
                  ) : null}
                </div>
                {present(vendor.contactPerson) ||
                present(vendor.mobileNumber) ||
                present(vendor.alternateContactPerson) ||
                present(vendor.alternateMobileNumber) ||
                present(vendor.email) ? (
                  <InfoSection title="Contact" icon={UserRound}>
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
                {present(vendor.taxRegistrationNumber) ? (
                  <InfoSection title="Company" icon={Building2}>
                    <FieldValue
                      label="GST / Tax number"
                      value={vendor.taxRegistrationNumber}
                      truncate
                      onCopy={copy}
                      copied={feedback === 'GST / Tax number'}
                    />
                  </InfoSection>
                ) : null}
                {present(vendor.country) || present(vendor.state) || present(vendor.city) || present(vendor.pinCode) || present(vendor.address) ? (
                  <InfoSection title="Location" icon={MapPin}>
                    {present(vendor.country) ? <FieldValue label="Country" value={vendor.country} /> : null}
                    {present(vendor.state) ? <FieldValue label="State" value={vendor.state} /> : null}
                    {present(vendor.pinCode) ? <FieldValue label="PIN Code" value={vendor.pinCode} /> : null}
                    {present(vendor.city) ? <FieldValue label="City" value={vendor.city} /> : null}
                    {present(vendor.address) ? <FieldValue label="Address" value={vendor.address} /> : null}
                  </InfoSection>
                ) : null}
                {present(vendor.productLink) && safeHref(vendor.productLink) ? (
                  <InfoSection title="Products" icon={Package}>
                    <FieldValue
                      label="Catalog link"
                      value={vendor.productLink}
                      href={safeHref(vendor.productLink) ?? undefined}
                      truncate
                    />
                  </InfoSection>
                ) : null}
                {vendor.bankDetailsState && vendor.bankDetailsState !== 'empty' ? (
                  <InfoSection title="Bank details" icon={Landmark}>
                    {vendor.bankDetailsState === 'locked' ? (
                      <FieldValue
                        label="Details"
                        value="Stored. They can be shown after encryption is configured."
                      />
                    ) : bankLoading ? (
                      <FieldValue label="Details" value="Loading…" />
                    ) : bankError ? (
                      <>
                        <dt className="pt-1 text-neutral-500">Details</dt>
                        <dd className="pt-1 text-destructive">{bankError}</dd>
                      </>
                    ) : parsedBank?.structured ? (
                      <>
                        {present(parsedBank.accountHolderName) ? (
                          <FieldValue
                            label="Account holder"
                            value={parsedBank.accountHolderName}
                            onCopy={copy}
                            copied={feedback === 'Account holder'}
                          />
                        ) : null}
                        {present(parsedBank.bankName) ? (
                          <FieldValue
                            label="Bank name"
                            value={parsedBank.bankName}
                            onCopy={copy}
                            copied={feedback === 'Bank name'}
                          />
                        ) : null}
                        {present(parsedBank.accountNumber) ? (
                          <FieldValue
                            label="Account number"
                            value={parsedBank.accountNumber}
                            onCopy={copy}
                            copied={feedback === 'Account number'}
                          />
                        ) : null}
                        {present(parsedBank.ifscCode) ? (
                          <FieldValue
                            label="IFSC code"
                            value={parsedBank.ifscCode}
                            onCopy={copy}
                            copied={feedback === 'IFSC code'}
                          />
                        ) : null}
                      </>
                    ) : present(bankText) ? (
                      <FieldValue
                        label="Details"
                        value={bankText}
                        onCopy={copy}
                        copied={feedback === 'Details'}
                      />
                    ) : (
                      <FieldValue label="Details" value="—" />
                    )}
                  </InfoSection>
                ) : null}
                {/* Catalogs & Documents hidden on supplier profile.
                <section className="mt-6 border-t pt-5">
                  <VendorDocuments vendorId={vendor.id} />
                </section>
                */}
                <InfoSection title="Record" icon={ClipboardList}>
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
  label,
  external,
}: {
  href: string
  icon: ReactNode
  label: string
  external?: boolean
}) {
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      className="grid size-9 place-items-center rounded-full border text-neutral-700 hover:border-black hover:text-neutral-900"
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {icon}
    </a>
  )
}

function SectionTitle({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-900">
      <Icon aria-hidden="true" size={16} strokeWidth={1.75} className="shrink-0 text-neutral-700" />
      {children}
    </h3>
  )
}

function InfoSection({
  title,
  icon,
  children,
}: {
  title: string
  icon: LucideIcon
  children: ReactNode
}) {
  return (
    <section className="mt-6 border-t pt-5">
      <div className="mb-3">
        <SectionTitle icon={icon}>{title}</SectionTitle>
      </div>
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
            className={`${textClass} flex-1 pt-1 text-[#1d4ed8] underline-offset-2 hover:underline`}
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
