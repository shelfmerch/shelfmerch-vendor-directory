import { timingSafeEqual } from 'node:crypto'
import type { RequestHandler } from 'express'
import { csrfCookieName } from '../modules/auth/cookies.js'
import { AppError } from '../utils/AppError.js'

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

export const assertCsrf = (cookieToken: unknown, headerToken: string | undefined): void => {
  if (typeof cookieToken !== 'string' || !headerToken) {
    throw new AppError('Request could not be verified', 403)
  }

  const cookie = Buffer.from(cookieToken)
  const header = Buffer.from(headerToken)

  if (cookie.length === 0 || cookie.length !== header.length || !timingSafeEqual(cookie, header)) {
    throw new AppError('Request could not be verified', 403)
  }
}

export const requireCsrf: RequestHandler = (req, _res, next) => {
  if (safeMethods.has(req.method)) {
    next()
    return
  }

  try {
    assertCsrf(req.cookies?.[csrfCookieName], req.get('x-csrf-token'))
    next()
  } catch (error) {
    next(error)
  }
}
