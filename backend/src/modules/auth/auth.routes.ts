import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { env } from '../../config/env.js'
import { authenticate } from '../../middleware/authenticate.js'
import { mailIsConfigured } from '../email/mailer.js'
import { acceptInvitation, deliverPasswordReset, validateInvitation } from '../users/employees.service.js'
import {
  loginEmployee,
  passwordResetResponseMessage,
  resetEmployeePassword,
  revokeRefreshSession,
  rotateRefreshSession,
} from './auth.service.js'
import { forgotPasswordSchema, loginSchema, resetPasswordSchema } from './auth.schemas.js'
import {
  clearAuthCookies,
  csrfCookieName,
  csrfCookieOptions,
  refreshCookieName,
  setAuthCookies,
} from './cookies.js'
import { createOpaqueToken } from './tokens.js'

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many login attempts. Please try again later.',
    })
  },
})

const readRefreshToken = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined

export const authRouter = Router()

authRouter.get('/csrf', (_req, res) => {
  const csrfToken = createOpaqueToken()
  res.cookie(csrfCookieName, csrfToken, csrfCookieOptions(env.cookieSecure))
  res.json({ success: true, data: { csrfToken } })
})

authRouter.post('/login', loginRateLimit, async (req, res) => {
  const body = loginSchema.parse(req.body)
  const result = await loginEmployee(body.email, body.password)
  setAuthCookies(res, result.accessToken, result.refreshToken)
  res.json({
    success: true,
    message: 'Login successful',
    data: result.profile,
  })
})

authRouter.post('/logout', async (req, res) => {
  await revokeRefreshSession(readRefreshToken(req.cookies?.[refreshCookieName]))
  clearAuthCookies(res)
  res.json({ success: true, message: 'Logged out' })
})

authRouter.get('/me', authenticate, (req, res) => {
  res.json({
    success: true,
    data: req.authUser,
  })
})

authRouter.post('/refresh', async (req, res) => {
  const result = await rotateRefreshSession(readRefreshToken(req.cookies?.[refreshCookieName]))
  setAuthCookies(res, result.accessToken, result.refreshToken)
  res.json({
    success: true,
    message: 'Session refreshed',
    data: result.profile,
  })
})

authRouter.get('/email-status', (_req, res) => {
  res.json({ success: true, data: { configured: mailIsConfigured() } })
})

authRouter.get('/invitations/validate', async (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : undefined
  const data = await validateInvitation(token)
  res.json({ success: true, data })
})

const acceptRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many attempts. Please try again later.',
    })
  },
})

authRouter.post('/invitations/accept', acceptRateLimit, async (req, res) => {
  const data = await acceptInvitation(req.body)
  res.json({
    success: true,
    message: 'Your account is ready. Sign in with your email and password.',
    data: { email: data.email },
  })
})

authRouter.post('/forgot-password', async (req, res) => {
  const body = forgotPasswordSchema.parse(req.body)
  await deliverPasswordReset(body.email)
  const configured = mailIsConfigured()

  res.json({
    success: true,
    message: configured
      ? 'If an account exists for that email, password reset instructions have been sent.'
      : passwordResetResponseMessage,
    data: { delivery: configured ? 'sent' : 'pending' },
  })
})

authRouter.post('/reset-password', async (req, res) => {
  const body = resetPasswordSchema.parse(req.body)
  await resetEmployeePassword(body.token, body.password)
  clearAuthCookies(res)
  res.json({ success: true, message: 'Password updated' })
})
