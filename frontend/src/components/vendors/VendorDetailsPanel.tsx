import { VendorDocuments } from '@/components/vendors/VendorDocuments'
import { notify } from '@/lib/feedback'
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

const firstPhone = (value: string) =>
  value.split(/\s*(?:,|;|\/|&|\n|\bor\b|\band\b)\s*/i).find((part) => part.trim())?.trim() ?? value

const telHref = (value: string) => {
  const part = firstPhone(value)
  const digits = part.replace(/\D/g, '')
  return `tel:${part.trim().startsWith('+') ? '+' : ''}${digits}`
}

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
  const bankVisible = bankFor === vendor?.id
  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(null), 1800)
    return () => window.clearTimeout(timer)
  }, [feedback])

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
          className="vendor-drawer fixed z-50 flex flex-col bg-white outline-none"
        >
          <header className="flex items-start justify-between gap-3 border-b px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="truncate text-xl font-semibold tracking-[-0.03em]">
                {vendor?.companyName ?? (loading ? 'Loading vendor' : 'Vendor')}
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

          <div className="flex-1 overflow-y-auto px-5 py-4">
            {loading ? <p className="text-sm text-neutral-500">Loading vendor details</p> : null}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            {vendor ? (
              <>
                <div className="mb-4 flex flex-wrap gap-2">
                  {vendor.categories.map((category) => (
                    <span
                      key={category.id}
                      className="rounded-md bg-neutral-100 px-2 py-1 text-xs font-medium text-neutral-700"
                    >
                      {category.name}
                    </span>
                  ))}
                </div>
                <div className="mb-4 flex flex-wrap gap-2">
                  {present(vendor.mobileNumber) ? (
                    <QuickLink href={telHref(vendor.mobileNumber)} icon={<Phone size={14} />}>
                      Call
                    </QuickLink>
                  ) : null}
                  {present(vendor.alternateMobileNumber) ? (
                    <QuickLink href={telHref(vendor.alternateMobileNumber)} icon={<Phone size={14} />}>
                      Call alternative
                    </QuickLink>
                  ) : null}
                  {present(vendor.whatsappNumber) ? (
                    <QuickLink
                      href={`https://wa.me/${firstPhone(vendor.whatsappNumber).replace(/\D/g, '')}`}
                      icon={<MessageCircle size={14} />}
                      external
                    >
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
                  {present(vendor.groupLink) && safeHref(vendor.groupLink) ? (
                    <QuickLink href={safeHref(vendor.groupLink) ?? ''} icon={<ExternalLink size={14} />} external>
                      Group link
                    </QuickLink>
                  ) : null}
                </div>
                <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-3 gap-y-3 text-sm">
                  {present(vendor.taxRegistrationNumber) ? (
                    <ContactDetail
                      label="GST / Tax number"
                      value={vendor.taxRegistrationNumber}
                      onCopy={copy}
                      copied={feedback === 'GST / Tax number'}
                    />
                  ) : null}
                  {present(vendor.contactPerson) ? <Detail label="Contact person" value={vendor.contactPerson} /> : null}
                  {present(vendor.mobileNumber) ? (
                    <ContactDetail label="Mobile" value={vendor.mobileNumber} onCopy={copy} copied={feedback === 'Mobile'} />
                  ) : null}
                  {present(vendor.whatsappNumber) ? (
                    <ContactDetail label="WhatsApp" value={vendor.whatsappNumber} onCopy={copy} copied={feedback === 'WhatsApp'} />
                  ) : null}
                  {present(vendor.email) ? (
                    <ContactDetail label="Email" value={vendor.email} onCopy={copy} copied={feedback === 'Email'} />
                  ) : null}
                  {present(vendor.alternateContactPerson) || present(vendor.alternateMobileNumber) ? (
                    <SectionLabel label="Alternative contact" />
                  ) : null}
                  {present(vendor.alternateContactPerson) ? (
                    <Detail label="Alternative contact" value={vendor.alternateContactPerson} />
                  ) : null}
                  {present(vendor.alternateMobileNumber) ? (
                    <ContactDetail
                      label="Alternative mobile"
                      value={vendor.alternateMobileNumber}
                      onCopy={copy}
                      copied={feedback === 'Alternative mobile'}
                    />
                  ) : null}
                  {present(vendor.country) || present(vendor.state) || present(vendor.city) || present(vendor.address) ? (
                    <SectionLabel label="Location" />
                  ) : null}
                  {present(vendor.country) ? <Detail label="Country" value={vendor.country} /> : null}
                  {present(vendor.state) ? <Detail label="State" value={vendor.state} /> : null}
                  {present(vendor.city) ? <Detail label="City" value={vendor.city} /> : null}
                  {present(vendor.address) ? <Detail label="Address" value={vendor.address} /> : null}
                  <SectionLabel label="Products" />
                  {present(vendor.productsOffered) ? <Detail label="Products offered" value={vendor.productsOffered} /> : null}
                  {present(vendor.productLink) ? <Detail label="Product link" value={vendor.productLink} /> : null}
                  {present(vendor.moq) ? <Detail label="MOQ" value={vendor.moq} /> : null}
                  {present(vendor.groupName) || present(vendor.groupLink) ? <SectionLabel label="Communication" /> : null}
                  {present(vendor.groupName) ? <Detail label="Group name" value={vendor.groupName} /> : null}
                  {present(vendor.groupLink) ? <Detail label="Group link" value={vendor.groupLink} /> : null}
                  {isAdmin && vendor.bankDetailsState && vendor.bankDetailsState !== 'empty' ? (
                    <>
                      <SectionLabel label="Bank details" />
                      <dt className="text-neutral-500">Bank details</dt>
                      <dd className="min-w-0 break-words">
                        {vendor.bankDetailsState === 'locked' ? (
                          'Stored. They can be shown after encryption is configured.'
                        ) : bankVisible ? (
                          vendor.bankDetails
                        ) : (
                          'Hidden'
                        )}
                        {vendor.bankDetailsState === 'available' ? (
                          <button
                            type="button"
                            className="ml-2 text-xs font-medium underline"
                            onClick={() => setBankFor(bankVisible ? null : vendor.id)}
                          >
                            {bankVisible ? 'Hide' : 'Reveal'}
                          </button>
                        ) : null}
                      </dd>
                    </>
                  ) : null}
                  <SectionLabel label="Record" />
                  <Detail label="Added by" value={vendor.createdBy?.name ?? '—'} />
                  <Detail label="Last updated by" value={vendor.updatedBy?.name ?? '—'} />
                  <Detail label="Created" value={formatWhen(vendor.createdAt)} />
                  <Detail label="Last updated" value={formatWhen(vendor.updatedAt)} />
                </dl>
                <VendorDocuments vendorId={vendor.id} isAdmin={isAdmin} />
              </>
            ) : null}
          </div>

          {vendor ? (
            <footer className="relative flex gap-3 border-t px-5 py-4">
              {isAdmin && (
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
              )}
              <Button className="h-10 flex-1 gap-2 rounded-lg max-[360px]:text-xs" asChild>
                <Link to={`/vendors/${vendor.id}/edit`}>
                  <Pencil /> Edit Vendor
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

function SectionLabel({ label }: { label: string }) {
  return <div className="col-span-2 pt-2 text-xs font-semibold tracking-wide text-neutral-500 uppercase">{label}</div>
}

function ContactDetail({
  label,
  value,
  onCopy,
  copied,
}: {
  label: string
  value?: string | null
  onCopy: (label: string, value: string) => void
  copied: boolean
}) {
  if (!value?.trim()) return null

  return (
    <>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="flex min-w-0 items-start gap-1">
        <span className="min-w-0 break-words">{value}</span>
        <button
          type="button"
          aria-label={`Copy ${label}`}
          title={`Copy ${label}`}
          className="-my-1.5 grid size-8 shrink-0 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2"
          onClick={() => onCopy(label, value)}
        >
          {copied ? <Check size={16} className="text-emerald-700" /> : <Copy size={15} />}
        </button>
      </dd>
    </>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </>
  )
}
