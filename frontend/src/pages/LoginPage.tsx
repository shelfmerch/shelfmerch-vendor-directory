import { useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { SessionScreen } from '@/components/SessionScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import { ApiError } from '@/services/api'
import { emailStatus } from '@/services/employees'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type LoginState = {
  notice?: string
  email?: string
  signInRequired?: boolean
}

const readLoginState = (value: unknown): LoginState => {
  if (!value || typeof value !== 'object') {
    return {}
  }

  const state = value as LoginState
  return {
    notice: typeof state.notice === 'string' ? state.notice : undefined,
    email: typeof state.email === 'string' ? state.email : undefined,
    signInRequired: state.signInRequired === true,
  }
}

export function LoginPage() {
  const { employee, loading, login, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const loginState = readLoginState(location.state)
  const notice = loginState.notice ?? null
  const [email, setEmail] = useState(loginState.email ?? '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resetEnabled, setResetEnabled] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [entered, setEntered] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    emailStatus()
      .then((body) => {
        if (!controller.signal.aborted) {
          setResetEnabled(body.data.configured)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResetEnabled(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [])

  if (loading) {
    return <SessionScreen />
  }

  if (employee && loginState.signInRequired && !entered) {
    const continueToLogin = async () => {
      setSigningOut(true)
      setError(null)

      try {
        await logout()
      } catch (caught) {
        setError(caught instanceof ApiError ? caught.message : 'Unable to sign out right now.')
      } finally {
        setSigningOut(false)
      }
    }

    return (
      <main className="flex min-h-svh items-center justify-center bg-background px-5 py-12 text-foreground">
        <div className="w-full max-w-md">
          <p className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">
            ShelfMerch
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Vendor Directory</h1>
          <section className="mt-8 rounded-xl border border-border bg-white p-6 shadow-sm sm:p-8">
            {notice ? <p className="text-sm">{notice}</p> : null}
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              This browser is signed in as {employee.name}. Sign out of this browser to continue.
              Sessions on other devices stay active.
            </p>
            {error ? (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button
              type="button"
              className="mt-6 h-11 w-full"
              disabled={signingOut}
              onClick={() => void continueToLogin()}
            >
              {signingOut ? 'Signing out' : 'Sign out and continue'}
            </Button>
          </section>
        </div>
      </main>
    )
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
      setEntered(true)
      await navigate('/vendors', { replace: true })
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
          {notice ? <p className="mt-3 text-sm">{notice}</p> : null}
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
            {resetEnabled ? (
              <Link to="/forgot-password" className="inline-block text-sm text-muted-foreground">
                Forgot password
              </Link>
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
