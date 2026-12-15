import type { CookieOptions, Response } from 'express'
import { env } from '../../config/env.js'
import { expiryToMs } from './tokens.js'

export const accessCookieName = 'access_token'
export const refreshCookieName = 'refresh_token'
export const csrfCookieName = 'csrf_token'

export const authCookieOptions = (
  secure: boolean,
  maxAgeMs: number,
  path = '/',
): CookieOptions => ({
  httpOnly: true,
  secure,
  sameSite: 'lax',
  path,
  maxAge: maxAgeMs,
})

export const csrfCookieOptions = (secure: boolean): CookieOptions => ({
  ...authCookieOptions(secure, expiryToMs(env.JWT_REFRESH_EXPIRY)),
  httpOnly: false,
})

const accessOptions = (): CookieOptions =>
  authCookieOptions(env.cookieSecure, expiryToMs(env.JWT_ACCESS_EXPIRY))

const refreshOptions = (): CookieOptions =>
  authCookieOptions(env.cookieSecure, expiryToMs(env.JWT_REFRESH_EXPIRY), '/api/v1/auth')

export const setAuthCookies = (res: Response, accessToken: string, refreshToken: string): void => {
  res.cookie(accessCookieName, accessToken, accessOptions())
  res.cookie(refreshCookieName, refreshToken, refreshOptions())
}

export const clearAuthCookies = (res: Response): void => {
  const access = accessOptions()
  const refresh = refreshOptions()
  const csrf = csrfCookieOptions(env.cookieSecure)

  res.clearCookie(accessCookieName, access)
  res.clearCookie(refreshCookieName, refresh)
  res.clearCookie(csrfCookieName, csrf)
}
