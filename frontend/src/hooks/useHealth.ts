import { useCallback, useEffect, useState } from 'react'
import { getHealth } from '@/services/api'
import type { HealthResponse } from '@/types/health'

export type HealthState =
  | { status: 'loading' }
  | { status: 'ok'; body: HealthResponse }
  | { status: 'error'; message: string }

export function useHealth() {
  const [requestId, setRequestId] = useState(0)
  const [state, setState] = useState<HealthState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()

    getHealth(controller.signal)
      .then((body) => {
        if (controller.signal.aborted) {
          return
        }

        setState({ status: 'ok', body })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }

        const message = error instanceof Error ? error.message : 'Unable to reach the API'
        setState({ status: 'error', message })
      })

    return () => {
      controller.abort()
    }
  }, [requestId])

  const reload = useCallback(() => {
    setState({ status: 'loading' })
    setRequestId((current) => current + 1)
  }, [])

  return { state, reload }
}
