import { Check, ChevronDown } from 'lucide-react'
import { Select } from 'radix-ui'

type Props<T extends string> = {
  label: string
  value: T
  options: Record<T, string>
  onChange: (value: T) => void
  id?: string
  className?: string
}

export function DirectorySelect<T extends string>({
  label,
  value,
  options,
  onChange,
  id,
  className,
}: Props<T>) {
  // Radix reserves the empty string for clearing a selection.
  const keys = Object.keys(options) as T[]
  return (
    <Select.Root
      value={value || 'all'}
      onValueChange={(next) => {
        const key = keys.find((key) => (key || 'all') === next)
        if (key !== undefined) onChange(key)
      }}
    >
      <Select.Trigger
        id={id}
        aria-label={label}
        className={[
          'directory-control flex items-center justify-between gap-3 px-3',
          className,
        ].join(' ')}
      >
        <Select.Value />
        <Select.Icon asChild>
          <ChevronDown size={16} className="text-neutral-500" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={5}
          collisionPadding={10}
          className="z-50 max-h-[var(--radix-select-content-available-height)] w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border bg-white p-1 text-sm tracking-[-0.015em] shadow-[0_4px_16px_#00000012]"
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
