import { AlertDialog } from 'radix-ui'
import { Button } from '@/components/ui/button'

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  pending,
  onCancel,
  onConfirm,
}: {
  title: string
  body: string
  confirmLabel: string
  pending: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <AlertDialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) onCancel()
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-60 bg-black/30" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-60 w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-white p-5 shadow-lg">
          <AlertDialog.Title className="text-base font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-neutral-600">
            {body}
          </AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button type="button" variant="outline" disabled={pending}>
                Cancel
              </Button>
            </AlertDialog.Cancel>
            <Button
              type="button"
              busy={pending}
              onClick={onConfirm}
              className={confirmLabel === 'Deactivate' ? 'bg-red-700 hover:bg-red-800' : undefined}
            >
              {pending ? 'Working' : confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
