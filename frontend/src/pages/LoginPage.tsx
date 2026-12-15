import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Navigate } from 'react-router'
import { SessionScreen } from '@/components/SessionScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import { ApiError } from '@/services/api'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function LoginPage() {
  const { employee, loading, login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (loading) {
    return <SessionScreen />
  }

  if (employee) {
    return <Navigate to="/vendors" replace />
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedEmail = email.trim()

    if (!trimmedEmail) {
      setError('Enter your work email.')
      return
    }

    if (!emailPattern.test(trimmedEmail)) {
      setError('Enter a valid work email.')
      return
    }

    if (!password) {
      setError('Enter your password.')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      await login(trimmedEmail, password)
    } catch (caught) {
      const message = caught instanceof ApiError ? caught.message : 'Unable to sign in right now.'
      setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-5 py-12 text-foreground">
      <div className="w-full max-w-md">
        <p className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">
          ShelfMerch
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Vendor Directory</h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          All your vendors. In one place.
        </p>

        <section className="mt-8 rounded-xl border border-border bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-semibold tracking-tight">Welcome back</h2>
          <form className="mt-6 space-y-4" onSubmit={(event) => void onSubmit(event)} noValidate>
            <div>
              <label htmlFor="email" className="text-sm font-medium">
                Work email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                inputMode="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                }}
                disabled={submitting}
                className="mt-2 h-11 w-full rounded-lg border border-border bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/15"
              />
            </div>
            <div>
              <label htmlFor="password" className="text-sm font-medium">
                Password
              </label>
              <div className="relative mt-2">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                  }}
                  disabled={submitting}
                  className="h-11 w-full rounded-lg border border-border bg-white px-3 pr-11 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/15"
                />
                <button
                  type="button"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => {
                    setShowPassword((current) => !current)
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="h-11 w-full" disabled={submitting}>
              {submitting ? 'Signing in' : 'Sign in'}
            </Button>
          </form>
        </section>
        <p className="mt-6 text-sm text-muted-foreground">Authorized ShelfMerch employees only.</p>
      </div>
    </main>
  )
}
