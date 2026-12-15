import { VendorDocuments } from '@/components/vendors/VendorDocuments'
import { notify } from '@/lib/feedback'
import { Button } from '@/components/ui/button'
import type { Vendor } from '@/types/vendor'
import { Check, CircleCheck, CircleSlash, Copy, Pencil, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'

type Props = {
  vendor?: Vendor
  loading: boolean
  error: string | null
  isAdmin: boolean
  onClose: () => void
  onStatus: () => void
}

const text = (value: string | null | undefined) => (value && value.trim().length > 0 ? value : '—')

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
  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(null), 1800)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      notify(label === 'Email' ? 'Email copied' : label + ' number copied')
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
                <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-3 gap-y-3 text-sm">
                  <Detail label="Contact person" value={text(vendor.contactPerson)} />
                  {Object.entries({
                    Mobile: vendor.mobileNumber,
                    WhatsApp: vendor.whatsappNumber,
                    Email: vendor.email,
                  }).map(([label, value]) => (
                    <ContactDetail
                      key={label}
                      label={label}
                      value={value}
                      onCopy={copy}
                      copied={feedback === label}
                    />
                  ))}
                  <Detail label="Country" value={vendor.country} />
                  <Detail label="State" value={text(vendor.state)} />
                  <Detail label="City" value={text(vendor.city)} />
                  <Detail label="Address" value={text(vendor.address)} />
                  <Detail label="MOQ" value={text(vendor.moq)} />
                  <Detail label="Added by" value={text(vendor.createdBy?.name)} />
                  <Detail label="Last updated by" value={text(vendor.updatedBy?.name)} />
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
  if (!value?.trim()) return <Detail label={label} value={text(value)} />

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
