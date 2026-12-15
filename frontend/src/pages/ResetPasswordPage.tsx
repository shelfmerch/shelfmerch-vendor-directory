import { notify } from '@/lib/feedback'
import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/services/api'
import { resetPassword } from '@/services/employees'

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()

    if (!token) {
      notify('This reset link is invalid or has expired.', 'error')
      setError('This reset link is invalid or has expired.')
      return
    }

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
      await resetPassword({ token, password })
      await navigate('/login', {
        replace: true,
        state: {
          notice: 'Your password has been updated. Sign in with the new password.',
          signInRequired: true,
        },
      })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The password could not be updated.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-5 py-12 text-foreground">
      <div className="w-full max-w-md">
        <img src="/shelfmerch.png" alt="ShelfMerch" width="146" className="mix-blend-multiply" />
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Choose a new password</h1>
        <section className="mt-8 rounded-xl border border-border bg-white p-6 shadow-sm sm:p-8">
          <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
            <label className="block text-sm font-medium" htmlFor="reset-password">
              New password
              <div className="relative">
                <input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-2 h-11 w-full rounded-lg border border-border bg-white px-3 pr-11 text-sm outline-none"
                />
                <button
                  type="button"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            <label className="block text-sm font-medium" htmlFor="reset-confirm">
              Confirm password
              <input
                id="reset-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="mt-2 h-11 w-full rounded-lg border border-border bg-white px-3 text-sm outline-none"
              />
            </label>
            <p className="text-sm text-muted-foreground">Use at least 12 characters.</p>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="h-11 w-full" busy={submitting}>
              {submitting ? 'Saving' : 'Update password'}
            </Button>
          </form>
        </section>
        <Link to="/login" className="mt-6 inline-block text-sm text-muted-foreground">
          Back to sign in
        </Link>
      </div>
    </main>
  )
}
