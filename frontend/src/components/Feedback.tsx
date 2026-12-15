import { CircleCheck, CircleAlert, Info, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { dismissToast, useFeedback } from '@/lib/feedback'

export function Feedback() {
  const { busy, toast } = useFeedback()
  return createPortal(
    <div
      data-live-announcer=""
      className="pointer-events-none fixed inset-x-0 top-0 z-[200] flex justify-center px-4"
    >
      {busy && (
        <div
          role="progressbar"
          aria-label="Loading"
          className="absolute inset-x-0 h-0.5 overflow-hidden bg-blue-100"
        >
          <div className="request-progress h-full w-1/3 bg-blue-600" />
        </div>
      )}
      <div aria-live="polite" aria-atomic="true">
        {toast && (
          <div
            role="status"
            onPointerDown={(event) => {
              // Keep the underlying dialog open and its input focused on dismissal.
              event.stopPropagation()
              event.preventDefault()
            }}
            className="pointer-events-auto mt-5 flex max-w-md items-center gap-3 rounded-xl border bg-white py-2 pr-2 pl-4 text-sm font-medium text-neutral-900 shadow-lg"
          >
            {toast.kind === 'success' ? (
              <CircleCheck className="size-5 shrink-0 text-emerald-600" />
            ) : toast.kind === 'error' ? (
              <CircleAlert className="size-5 shrink-0 text-red-600" />
            ) : (
              <Info className="size-5 shrink-0 text-blue-600" />
            )}
            <span className="wrap-anywhere">{toast.message}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={dismissToast}
              className="grid size-8 shrink-0 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100"
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
