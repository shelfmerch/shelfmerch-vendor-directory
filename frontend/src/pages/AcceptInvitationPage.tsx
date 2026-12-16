import { notify } from '@/lib/feedback'
import { useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/services/api'
import { acceptInvitation, validateInvitation } from '@/services/employees'

const fieldClass =
  'mt-2 h-11 w-full rounded-lg border border-border bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/15'

export function AcceptInvitationPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(token.length > 0)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const missingToken = token.length === 0

  useEffect(() => {
    if (missingToken) {
      return
    }

    const controller = new AbortController()
    validateInvitation(token)
      .then((body) => {
        if (controller.signal.aborted) {
          return
        }
        setName(body.data.name)
        setEmail(body.data.email)
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        setError(
          caught instanceof ApiError ? caught.message : 'This invitation is no longer valid.',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [missingToken, token])

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()

    if (password.length < 12) {
      notify('Use at least 12 characters.', 'error')
      setError('Use at least 12 characters.')
      return
    }

    if (password !== confirmPassword) {
      notify('Passwords do not match.', 'error')
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      await acceptInvitation({ token, password, confirmPassword })
      await navigate('/login', {
        replace: true,
        state: {
          notice: 'Your account is ready. Sign in with your email and password.',
          email,
          signInRequired: true,
        },
      })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The account could not be activated.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-5 py-12 text-foreground">
      <div className="w-full max-w-md">
        <img src="/shelfmerch.png" alt="ShelfMerch" width="146" className="mix-blend-multiply" />
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Welcome</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Create a password to access the ShelfMerch Supplier Directory.
        </p>
        <section className="mt-8 rounded-xl border border-border bg-white p-6 shadow-sm sm:p-8">
          {loading ? <p className="text-sm text-muted-foreground">Checking invitation</p> : null}
          {missingToken || (!loading && error && !email) ? (
            <div>
              <p role="alert" className="text-sm text-destructive">
                {missingToken ? 'This invitation is no longer valid.' : error}
              </p>
              <Link to="/login" className="mt-4 inline-block text-sm font-medium">
                Back to sign in
              </Link>
            </div>
          ) : null}
          {!loading && email ? (
            <form className="space-y-4" onSubmit={(event) => void onSubmit(event)} noValidate>
              <div>
                <p className="text-sm font-medium">{name}</p>
                <p className="mt-1 text-sm text-muted-foreground">{email}</p>
              </div>
              <label className="block text-sm font-medium" htmlFor="new-password">
                Create password
                <div className="relative">
                  <input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={`${fieldClass} pr-11`}
                  />
                  <VisibilityButton
                    shown={showPassword}
                    onToggle={() => setShowPassword((current) => !current)}
                  />
                </div>
              </label>
              <label className="block text-sm font-medium" htmlFor="confirm-password">
                Confirm password
                <input
                  id="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className={fieldClass}
                />
              </label>
              <p className="text-sm text-muted-foreground">Use at least 12 characters.</p>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <Button type="submit" className="h-11 w-full" busy={submitting}>
                {submitting ? 'Activating' : 'Activate Account'}
              </Button>
            </form>
          ) : null}
        </section>
      </div>
    </main>
  )
}

function VisibilityButton({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground"
      aria-label={shown ? 'Hide password' : 'Show password'}
      aria-pressed={shown}
      onClick={onToggle}
    >
      {shown ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  )
}
