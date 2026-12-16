import { Mail } from 'lucide-react'
import { AuthLayout } from '@/components/AuthLayout'
import { notify } from '@/lib/feedback'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/services/api'
import { requestPasswordReset } from '@/services/employees'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    setMessage(null)

    try {
      const body = await requestPasswordReset(email.trim())
      notify(body.message, body.success ? 'success' : 'error')
      setMessage(body.message)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The request could not be completed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Forgot password?">
      <p className="-mt-4 mb-6 text-center text-sm leading-6 text-neutral-600">
        Enter your work email to get a password reset link.
      </p>
      <form onSubmit={onSubmit}>
        <div className="login-field">
          <Mail size={19} aria-hidden="true" />
          <input
            id="reset-email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            placeholder=" "
            required
            disabled={submitting}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <label htmlFor="reset-email">Work email</label>
        </div>
        {message && (
          <p role="status" className="mt-4 text-sm">
            {message}
          </p>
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
          {submitting ? 'Sending...' : 'Send reset link'}
        </Button>
      </form>
      <Link
        to="/login"
        className="mx-auto mt-4 block w-fit text-sm text-neutral-600 underline underline-offset-2 hover:text-black"
      >
        Back to sign in
      </Link>
    </AuthLayout>
  )
}
