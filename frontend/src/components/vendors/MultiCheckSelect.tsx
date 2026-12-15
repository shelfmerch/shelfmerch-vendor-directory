import { Check, ChevronDown } from 'lucide-react'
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
}

export function MultiCheckSelect({
  id,
  values,
  options,
  placeholder,
  onChange,
  invalid,
  disabled,
}: Props) {
  const [query, setQuery] = useState('')
  const selected = useMemo(() => new Set(values), [values])
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return options.filter((option) => option.label.toLowerCase().includes(needle))
  }, [options, query])
  const summary =
    values.length === 0
      ? placeholder
      : values.length === 1
        ? (options.find((option) => option.value === values[0])?.label ?? '1 selected')
        : `${values.length} selected`

  const toggle = (value: string) => {
    onChange(selected.has(value) ? values.filter((item) => item !== value) : [...values, value])
  }

  return (
    <Popover.Root
      onOpenChange={(open) => {
        if (!open) setQuery('')
      }}
    >
      <Popover.Trigger
        id={id}
        type="button"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className="directory-control flex w-full items-center justify-between gap-3 px-3 text-left disabled:opacity-60"
      >
        <span className={values.length === 0 ? 'truncate text-neutral-500' : 'truncate'}>{summary}</span>
        <ChevronDown size={16} className="shrink-0 text-neutral-500" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={5}
          collisionPadding={10}
          className="z-50 flex max-h-80 w-[var(--radix-popover-trigger-width)] min-w-56 flex-col overflow-hidden rounded-lg border bg-white p-1 text-sm shadow-[0_4px_16px_#00000012]"
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            aria-label={placeholder}
            className="mx-1 mt-1 mb-1 h-9 rounded-md border px-2"
          />
          <div className="overflow-y-auto">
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
