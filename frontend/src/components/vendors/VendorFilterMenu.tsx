import { MultiCheckSelect } from '@/components/vendors/MultiCheckSelect'
import { SearchableSelect } from '@/components/vendors/SearchableSelect'
import { Button } from '@/components/ui/button'
import { DirectorySelect } from '@/components/ui/DirectorySelect'
import { useMatchMedia } from '@/hooks/useMatchMedia'
import type { VendorStatus } from '@/types/vendor'
import { SlidersHorizontal, X } from 'lucide-react'
import { Dialog, Popover } from 'radix-ui'

export type VendorFilterDraft = {
  categoryId: string[]
  country: string
  state: string
  city: string
  status: VendorStatus | ''
}

type Props = {
  open: boolean
  count: number
  draft: VendorFilterDraft
  categoryOptions: { value: string; label: string }[]
  countries: string[]
  states: string[]
  cities: string[]
  loading: boolean
  onOpenChange: (open: boolean) => void
  onChange: (draft: VendorFilterDraft) => void
  onApply: () => void
  onClear: () => void
}

const keepOpen = (event: { target: EventTarget | null; preventDefault: () => void }) => {
  const target = event.target

  if (target instanceof Element && target.closest('[data-radix-popper-content-wrapper]')) {
    event.preventDefault()
  }
}

export function VendorFilterMenu({
  open,
  count,
  draft,
  categoryOptions,
  countries,
  states,
  cities,
  loading,
  onOpenChange,
  onChange,
  onApply,
  onClear,
}: Props) {
  const waiting = loading && countries.length === 0 && states.length === 0 && cities.length === 0
  const narrow = useMatchMedia('(max-width: 800px)')
  const draftActive =
    draft.categoryId.length > 0 || Boolean(draft.country || draft.state || draft.city || draft.status)
  const fields = (
    <>
      <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto px-3 py-3">
        <label className="grid gap-1 text-xs font-medium text-neutral-500">
          Product categories
          <MultiCheckSelect
            values={draft.categoryId}
            options={categoryOptions}
            placeholder="All categories"
            onChange={(categoryId) => onChange({ ...draft, categoryId })}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-neutral-500">
          Country
          <SearchableSelect
            value={draft.country}
            options={countries}
            placeholder={waiting ? 'Loading countries' : 'All countries'}
            emptyLabel="All countries"
            disabled={waiting}
            onChange={(country) => onChange({ ...draft, country, state: '', city: '' })}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-neutral-500">
          State
          <SearchableSelect
            value={draft.state}
            options={states}
            placeholder={waiting ? 'Loading states' : 'All states'}
            emptyLabel="All states"
            disabled={waiting}
            onChange={(state) => onChange({ ...draft, state, city: '' })}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-neutral-500">
          City
          <SearchableSelect
            value={draft.city}
            options={cities}
            placeholder={waiting ? 'Loading cities' : 'All cities'}
            emptyLabel="All cities"
            disabled={waiting}
            onChange={(city) => onChange({ ...draft, city })}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-neutral-500">
          Supplier status
          <DirectorySelect
            label="Supplier status"
            className="w-full"
            value={draft.status}
            options={{ '': 'All statuses', active: 'Active', inactive: 'Inactive' }}
            onChange={(status) => onChange({ ...draft, status })}
          />
        </label>
      </div>
      <div className="flex items-center justify-between gap-2 border-t px-3 py-3">
        <button
          type="button"
          className="h-11 px-1 text-sm font-medium disabled:text-neutral-400"
          onClick={onClear}
          disabled={!draftActive && count === 0}
        >
          Clear All
        </button>
        <Button type="button" className="h-11 rounded-md px-3" onClick={onApply}>
          Apply Filters
        </Button>
      </div>
    </>
  )

  if (narrow) {
    return (
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Trigger
          type="button"
          className="vendor-filter-button directory-control inline-flex shrink-0 items-center gap-2 px-3 text-sm"
          aria-label={count > 0 ? `Filters, ${count} active` : 'Filters'}
        >
          <SlidersHorizontal size={16} />
          <span className="vendor-filter-label">Filters</span>
          {count > 0 ? <span className="vendor-filter-count">{count}</span> : null}
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="more-overlay" />
          <Dialog.Content
            className="vendor-filter-sheet fixed z-[70] flex flex-col bg-white text-sm shadow-[0_-8px_24px_#00000014]"
            onPointerDownOutside={(event) => {
              const target = event.target
              if (
                target instanceof Element &&
                target.closest('[data-radix-popper-content-wrapper], [role="listbox"]')
              ) {
                event.preventDefault()
              }
            }}
          >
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
            {fields}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    )
  }

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger
        type="button"
        className="vendor-filter-button directory-control inline-flex shrink-0 items-center gap-2 px-3 text-sm"
        aria-label={count > 0 ? `Filters, ${count} active` : 'Filters'}
      >
        <SlidersHorizontal size={16} />
        <span className="vendor-filter-label">Filters</span>
        {count > 0 ? <span className="vendor-filter-count">{count}</span> : null}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          onInteractOutside={keepOpen}
          onFocusOutside={keepOpen}
          className="vendor-filter-popover z-40 flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-[min(20rem,calc(100vw-1.5rem))] flex-col rounded-lg border bg-white text-sm shadow-[0_4px_16px_#00000012]"
        >
          <div className="flex items-center justify-between gap-3 px-3 pt-3">
            <p className="font-medium">Filters</p>
            <Popover.Close
              type="button"
              className="grid size-7 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-black"
              aria-label="Close filters"
            >
              <X size={16} />
            </Popover.Close>
          </div>
          {fields}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
