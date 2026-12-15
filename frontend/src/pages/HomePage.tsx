import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { type HealthState, useHealth } from '@/hooks/useHealth'

function statusCopy(state: HealthState): { title: string; detail: string } {
  if (state.status === 'loading') {
    return { title: 'Checking', detail: 'Contacting the API.' }
  }

  if (state.status === 'ok') {
    return {
      title: 'Reachable',
      detail: `${state.body.data.service} · uptime ${state.body.data.uptimeSeconds}s`,
    }
  }

  return { title: 'Unavailable', detail: state.message }
}

export function HomePage() {
  const { state, reload } = useHealth()
  const status = statusCopy(state)

  return (
    <main className="min-h-svh bg-background text-foreground">
      <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col justify-center px-5 py-16 sm:px-8">
        <p className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">
          ShelfMerch
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">Vendor Directory</h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
          Internal foundation is ready. Vendor records, search, and documents will be added in the
          next phases.
        </p>

        <section className="mt-10 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">API status</p>
              <p className="mt-1 text-lg font-medium">{status.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{status.detail}</p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void reload()
              }}
              disabled={state.status === 'loading'}
            >
              <RefreshCw />
              Recheck
            </Button>
          </div>
        </section>
      </div>
    </main>
  )
}
