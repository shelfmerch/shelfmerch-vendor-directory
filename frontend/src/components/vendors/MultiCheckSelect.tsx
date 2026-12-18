import { FloatingField } from '@/components/ui/FloatingField'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useMemo, useState } from 'react'

export type CheckOption = {
  value: string
  label: string
  hint?: string
}

type Props = {
  id?: string
  values: string[]
  options: CheckOption[]
  placeholder: string
  onChange: (values: string[]) => void
  invalid?: boolean
  disabled?: boolean
  label?: string
  required?: boolean
  error?: string | null
}

export function MultiCheckSelect({
  id,
  values,
  options,
  placeholder,
  onChange,
  invalid,
  disabled,
  label,
  required,
  error,
}: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const selected = useMemo(() => new Set(values), [values])
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return options.filter((option) => option.label.toLowerCase().includes(needle))
  }, [options, query])
  const summary =
    values.length === 0
      ? ''
      : values.length === 1
        ? (options.find((option) => option.value === values[0])?.label ?? '1 selected')
        : `${values.length} selected`

  const toggle = (value: string) => {
    onChange(selected.has(value) ? values.filter((item) => item !== value) : [...values, value])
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
        className={values.length === 0 && !label ? 'min-w-0 flex-1 truncate text-neutral-500' : 'min-w-0 flex-1 truncate'}
      >
        {label ? summary : summary || placeholder}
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
          floated={open || values.length > 0}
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
          className="z-[80] flex max-h-80 w-[var(--radix-popover-trigger-width)] min-w-56 flex-col overflow-hidden rounded-lg border bg-white text-sm shadow-[0_4px_16px_#00000012]"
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
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search"
                aria-label={label ? `Search ${label}` : placeholder}
                className="h-10 w-full rounded-md border border-neutral-200 bg-white pr-3 pl-8 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-neutral-900"
              />
            </label>
          </div>
          <div className="overflow-y-auto p-1">
            {filtered.map((option) => {
              const checked = selected.has(option.value)
              return (
                <label
                  key={option.value}
                  className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-neutral-100"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-neutral-900"
                    checked={checked}
                    onChange={() => toggle(option.value)}
                  />
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {option.hint ? <span className="text-xs text-neutral-500">{option.hint}</span> : null}
                  {checked ? <Check size={15} className="shrink-0" /> : null}
                </label>
              )
            })}
            {filtered.length === 0 ? <p className="px-2 py-3 text-neutral-500">No matches</p> : null}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
