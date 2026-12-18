import { FloatingField } from '@/components/ui/FloatingField'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useMemo, useRef, useState } from 'react'

type Props = {
  id?: string
  value: string
  options: readonly string[]
  placeholder: string
  emptyLabel?: string
  onChange: (value: string) => void
  disabled?: boolean
  invalid?: boolean
  label?: string
  required?: boolean
  error?: string | null
}

export function SearchableSelect({
  id,
  value,
  options,
  placeholder,
  emptyLabel,
  onChange,
  disabled,
  invalid,
  label,
  required,
  error,
}: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return options.filter((option) => option.toLowerCase().includes(needle))
  }, [options, query])

  const choose = (next: string) => {
    onChange(next)
    setOpen(false)
    setQuery('')
  }

  const trigger = (
    <Popover.Trigger
      id={id}
      type="button"
      disabled={disabled}
      aria-invalid={invalid || Boolean(error) || undefined}
      aria-labelledby={label && id ? `${id}-label ${id}-value` : undefined}
      className={
        label
          ? 'float-control flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed'
          : 'directory-control flex w-full items-center justify-between gap-3 px-3 text-left disabled:opacity-60'
      }
    >
      <span
        id={label && id ? `${id}-value` : undefined}
        className={value || label ? 'min-w-0 flex-1 truncate' : 'min-w-0 flex-1 truncate text-neutral-500'}
      >
        {label ? value : value || placeholder}
      </span>
      <ChevronDown size={16} className="shrink-0 text-neutral-500" />
    </Popover.Trigger>
  )

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery('')
      }}
    >
      {label && id ? (
        <FloatingField
          id={id}
          label={label}
          required={required}
          error={error}
          invalid={invalid}
          floated={open || value.length > 0}
        >
          {trigger}
        </FloatingField>
      ) : (
        trigger
      )}
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={5}
          collisionPadding={10}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            searchRef.current?.focus()
          }}
          className="z-[80] flex max-h-80 w-[var(--radix-popover-trigger-width)] flex-col overflow-hidden rounded-lg border bg-white text-sm shadow-[0_4px_16px_#00000012]"
        >
          <div className="shrink-0 border-b bg-neutral-50/80 p-2">
            <label className="relative block">
              <Search
                aria-hidden="true"
                size={15}
                strokeWidth={1.75}
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-neutral-400"
              />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    const first = filtered[0]
                    if (first) choose(first)
                  }
                }}
                placeholder="Search"
                aria-label={label ? `Search ${label}` : placeholder}
                className="h-10 w-full rounded-md border border-neutral-200 bg-white pr-3 pl-8 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-neutral-900"
              />
            </label>
          </div>
          <div className="overflow-y-auto p-1">
            {emptyLabel ? (
              <button
                type="button"
                className="flex min-h-9 w-full items-center justify-between rounded-md px-2 text-left hover:bg-neutral-100"
                onClick={() => choose('')}
              >
                {emptyLabel}
                {value === '' ? <Check size={15} /> : null}
              </button>
            ) : null}
            {filtered.map((option) => (
              <button
                key={option}
                type="button"
                className="flex min-h-9 w-full items-center justify-between gap-3 rounded-md px-2 text-left hover:bg-neutral-100"
                onClick={() => choose(option)}
              >
                <span className="truncate">{option}</span>
                {option === value ? <Check size={15} className="shrink-0" /> : null}
              </button>
            ))}
            {filtered.length === 0 ? (
              <p className="px-2 py-3 text-neutral-500">No matches</p>
            ) : null}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
