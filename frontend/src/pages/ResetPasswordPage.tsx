import { notify } from '@/lib/feedback'
import { isPasswordLongEnough, maxPasswordLength, passwordPolicyMessage } from '@/lib/password-policy'
import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/services/api'
import { useAuth } from '@/hooks/useAuth'
import { AuthLayout } from '@/components/AuthLayout'

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''
  const { resetPassword, loading } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()

    if (loading || submitting) return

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
      await resetPassword(token, password)
      await navigate('/login', {
        replace: true,
        state: {
          notice: 'Your password has been updated. Sign in with the new password.',
        },
      })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The password could not be updated.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!token) {
    return (
      <AuthLayout title="Reset link missing">
        <p className="text-center text-sm">Open the link in your email or request a new one.</p>
        <Button asChild className="mt-6 h-11 w-full">
          <Link to="/forgot-password">Request a new link</Link>
        </Button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Choose a new password">
      <form onSubmit={onSubmit}>
        <p className="-mt-4 mb-6 text-center text-sm text-neutral-600">
          {passwordPolicyMessage}
        </p>
        <div className="login-field">
          <LockKeyhole size={19} aria-hidden="true" />
          <input
            id="reset-password"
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
          <label htmlFor="reset-password">New password</label>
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
            id="reset-confirm"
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
          <label htmlFor="reset-confirm">Confirm password</label>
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
          disabled={loading}
        >
          {submitting ? 'Saving...' : 'Update password'}
        </Button>
      </form>
      <Link
        to="/forgot-password"
        className="mx-auto mt-4 block w-fit text-sm text-neutral-600 underline underline-offset-2 hover:text-black"
      >
        Request a new reset link
      </Link>
    </AuthLayout>
  )
}
