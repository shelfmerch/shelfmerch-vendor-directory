import { notify } from '@/lib/feedback'
import { isPasswordLongEnough, maxPasswordLength, passwordPolicyMessage } from '@/lib/password-policy'
import { useEffect, useState, type FormEvent } from 'react'
import { AuthLayout } from '@/components/AuthLayout'
import { Eye, EyeOff, LockKeyhole, LoaderCircle } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/services/api'
import { acceptInvitation, validateInvitation } from '@/services/employees'

export function AcceptInvitationPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  return <InvitationForm key={token} token={token} />
}

function InvitationForm({ token }: { token: string }) {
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

    if (!isPasswordLongEnough(password)) {
      notify(passwordPolicyMessage, 'error')
      setError(passwordPolicyMessage)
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

  if (loading) {
    return (
      <AuthLayout title="Checking invitation">
        <div role="status" className="flex justify-center">
          <LoaderCircle className="size-6 animate-spin" aria-hidden="true" />
          <span className="sr-only">Checking invitation</span>
        </div>
      </AuthLayout>
    )
  }

  if (missingToken || !email) {
    return (
      <AuthLayout title="Invitation unavailable">
        <p role="alert" className="text-center text-sm text-neutral-600">
          {error || 'This invitation is no longer valid.'}
        </p>
        <Button asChild className="mt-6 h-11 w-full">
          <Link to="/login">Back to sign in</Link>
        </Button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Welcome">
      <div className="-mt-4 mb-6 text-center text-sm [overflow-wrap:anywhere]">
        <p className="font-medium">{name}</p>
        <p className="mt-1 text-neutral-600">{email}</p>
      </div>
      <form onSubmit={onSubmit} noValidate>
        <div className="login-field">
          <LockKeyhole size={19} aria-hidden="true" />
          <input
            id="new-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder=" "
            maxLength={maxPasswordLength}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting}
          />
          <label htmlFor="new-password">Create password</label>
          <button
            type="button"
            className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-neutral-500 hover:text-black"
            aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((current) => !current)}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <div className="login-field mt-5">
          <LockKeyhole size={19} aria-hidden="true" />
          <input
            id="confirm-password"
            name="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder=" "
            maxLength={maxPasswordLength}
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            disabled={submitting}
          />
          <label htmlFor="confirm-password">Confirm password</label>
        </div>
        {!error && (
          <p className="mt-4 text-sm text-neutral-600">{passwordPolicyMessage}</p>
        )}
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
          {submitting ? 'Activating...' : 'Activate Account'}
        </Button>
      </form>
    </AuthLayout>
  )
}
