import { notify } from '@/lib/feedback'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { CircleArrowRight, Eye, EyeOff } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { SessionScreen } from '@/components/SessionScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import { ApiError } from '@/services/api'
import './login.css'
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
  const sessionExpired = new URLSearchParams(location.search).get('session') === 'expired'
  const notice =
    loginState.notice ?? (sessionExpired ? 'Your session expired. Sign in again.' : null)
  const [email, setEmail] = useState(loginState.email ?? '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resetEnabled, setResetEnabled] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [entered, setEntered] = useState(false)

  useEffect(() => {
    if (notice) notify(notice, sessionExpired ? 'info' : 'success')
  }, [notice, sessionExpired])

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
      <LoginLayout title="Vendor Directory">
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
          busy={signingOut}
          onClick={() => void continueToLogin()}
        >
          {signingOut ? 'Signing out' : 'Sign out and continue'}
        </Button>
      </LoginLayout>
    )
  }

  if (employee) {
    return <Navigate to="/vendors" replace />
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedEmail = email.trim()

    if (!trimmedEmail) {
      notify('Enter your work email.', 'error')
      setError('Enter your work email.')
      return
    }

    if (!emailPattern.test(trimmedEmail)) {
      notify('Enter a valid work email.', 'error')
      setError('Enter a valid work email.')
      return
    }

    if (!password) {
      notify('Enter your password.', 'error')
      setError('Enter your password.')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      await login(trimmedEmail, password)
      notify('Logged in')
      setEntered(true)
      await navigate('/dashboard', { replace: true })
    } catch (caught) {
      const message = caught instanceof ApiError ? caught.message : 'Unable to sign in right now.'
      setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <LoginLayout title="Welcome back">
      {notice && (
        <p role="status" className="mb-5 text-sm">
          {notice}
        </p>
      )}
      <form onSubmit={onSubmit} noValidate>
        <div className="login-field">
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            placeholder=" "
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting}
          />
          <label htmlFor="email">Work email</label>
        </div>
        <div className="login-field mt-5">
          <input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder=" "
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting}
          />
          <label htmlFor="password">Password</label>
          <button
            type="button"
            className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-neutral-500 hover:text-black"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((current) => !current)}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        <Button
          type="submit"
          className="mt-6 h-11 w-full rounded-[10px] bg-[#1c1c1c] text-[15px] font-semibold"
          busy={submitting}
        >
          {submitting ? 'Logging in...' : 'Log in'}
        </Button>
      </form>
      {resetEnabled && (
        <Link
          to="/forgot-password"
          className="mx-auto mt-4 block w-fit text-sm text-neutral-600 underline underline-offset-2 hover:text-black"
        >
          Forgot your password?
        </Link>
      )}
    </LoginLayout>
  )
}

function LoginLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="login-layout">
      <section className="grid place-items-center px-6 py-10">
        <div className="w-full max-w-[380px]">
          <img
            src="/shelfmerch.png"
            alt="ShelfMerch"
            width="236"
            className="mx-auto mb-12 max-w-[72%]"
          />
          <h1 className="mb-8 text-center text-3xl font-semibold tracking-[-0.04em] sm:text-[32px]">
            {title}
          </h1>
          {children}
          <footer className="mt-10 text-center text-xs leading-5 text-neutral-500">
            <p>&copy; {new Date().getFullYear()} ShelfMerch. All rights reserved.</p>
            <div className="mt-1 flex justify-center gap-3 underline-offset-2">
              <a
                className="underline hover:text-black"
                href="https://shelfmerch.com/terms-of-conditions"
                target="_blank"
                rel="noopener noreferrer"
              >
                Terms of Service
              </a>
              <span aria-hidden="true">&middot;</span>
              <a
                className="underline hover:text-black"
                href="https://shelfmerch.com/privacy-policy"
                target="_blank"
                rel="noopener noreferrer"
              >
                Privacy Policy
              </a>
            </div>
          </footer>
        </div>
      </section>
      <aside className="login-art">
        <div className="directory-intro">
          <h2>
            All your vendors, <br />
            in one place
          </h2>
          <p>Search the ShelfMerch directory by supplier name, category or location.</p>
          <p>Open a vendor profile to find a contact person, phone number and email address.</p>
          <p className="font-semibold">For ShelfMerch employees only.</p>
          <button
            type="button"
            onClick={() =>
              document
                .querySelector<HTMLElement>(
                  '.login-layout section input, .login-layout section button',
                )
                ?.focus()
            }
          >
            Log in to get started <CircleArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      </aside>
    </main>
  )
}
