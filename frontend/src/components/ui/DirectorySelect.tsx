import { FloatingField } from '@/components/ui/FloatingField'
import { Check, ChevronDown } from 'lucide-react'
import { Select } from 'radix-ui'
import { useState } from 'react'

type Props<T extends string> = {
  label: string
  value: T
  options: Record<T, string>
  onChange: (value: T) => void
  id?: string
  className?: string
  fieldLabel?: string
  required?: boolean
}

export function DirectorySelect<T extends string>({
  label,
  value,
  options,
  onChange,
  id,
  className,
  fieldLabel,
  required,
}: Props<T>) {
  const [open, setOpen] = useState(false)
  // Radix reserves the empty string for clearing a selection.
  const keys = Object.keys(options) as T[]
  const floating = Boolean(fieldLabel && id)
  const trigger = (
    <Select.Trigger
      id={id}
      aria-label={floating ? undefined : label}
      aria-labelledby={floating ? `${id}-label ${id}-value` : undefined}
      className={
        floating
          ? 'float-control flex items-center justify-between gap-2 text-left'
          : ['directory-control flex items-center justify-between gap-3 px-3', className].join(' ')
      }
    >
      <span id={floating ? `${id}-value` : undefined} className="min-w-0 flex-1 truncate text-left">
        <Select.Value />
      </span>
      <Select.Icon asChild>
        <ChevronDown size={16} className="shrink-0 text-neutral-500" />
      </Select.Icon>
    </Select.Trigger>
  )

  return (
    <Select.Root
      value={value || 'all'}
      open={open}
      onOpenChange={setOpen}
      onValueChange={(next) => {
        const key = keys.find((key) => (key || 'all') === next)
        if (key !== undefined) onChange(key)
      }}
    >
      {floating ? (
        <FloatingField
          id={id ?? ''}
          label={fieldLabel ?? ''}
          required={required}
          floated={open || Boolean(value)}
        >
          {trigger}
        </FloatingField>
      ) : (
        trigger
      )}
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={5}
          collisionPadding={10}
          className="z-[80] max-h-[var(--radix-select-content-available-height)] w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border bg-white p-1 text-sm tracking-[-0.015em] shadow-[0_4px_16px_#00000012]"
        >
          <Select.Viewport>
            {keys.map((key) => (
              <Select.Item
                key={key}
                value={key || 'all'}
                className="flex min-h-9 cursor-pointer items-center justify-between rounded-md px-2 outline-none select-none data-[state=checked]:bg-neutral-100 data-[state=checked]:font-medium data-[highlighted]:bg-neutral-200/70"
              >
                <Select.ItemText>{options[key]}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check size={15} />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
