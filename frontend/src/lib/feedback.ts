import { useSyncExternalStore } from 'react'

type Toast = { kind: 'success' | 'error' | 'info'; message: string }

const listeners = new Set<() => void>()
let state = { busy: false, toast: null as Toast | null }
let requests = 0
let progressTimer: number
let toastTimer: number

function update(changes: Partial<typeof state>) {
  state = { ...state, ...changes }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useFeedback() {
  return useSyncExternalStore(subscribe, () => state)
}

export function startRequest() {
  if (++requests === 1) {
    progressTimer = window.setTimeout(() => update({ busy: true }), 200)
  }
  return () => {
    if (--requests === 0) {
      window.clearTimeout(progressTimer)
      if (state.busy) update({ busy: false })
    }
  }
}

export function dismissToast() {
  window.clearTimeout(toastTimer)
  update({ toast: null })
}

export function notify(message: string, kind: Toast['kind'] = 'success') {
  window.clearTimeout(toastTimer)
  update({ toast: { kind, message } })
  toastTimer = window.setTimeout(dismissToast, kind === 'error' ? 5500 : 3200)
}
