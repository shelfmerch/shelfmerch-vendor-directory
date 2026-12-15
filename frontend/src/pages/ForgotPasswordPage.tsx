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
    <main className="flex min-h-svh items-center justify-center bg-background px-5 py-12 text-foreground">
      <div className="w-full max-w-md">
        <img src="/shelfmerch.png" alt="ShelfMerch" width="146" className="mix-blend-multiply" />
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Reset password</h1>
        <section className="mt-8 rounded-xl border border-border bg-white p-6 shadow-sm sm:p-8">
          <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
            <label className="block text-sm font-medium" htmlFor="reset-email">
              Work email
              <input
                id="reset-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 h-11 w-full rounded-lg border border-border bg-white px-3 text-sm outline-none"
              />
            </label>
            {message ? <p className="text-sm">{message}</p> : null}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="h-11 w-full" busy={submitting}>
              {submitting ? 'Sending' : 'Send reset link'}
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
