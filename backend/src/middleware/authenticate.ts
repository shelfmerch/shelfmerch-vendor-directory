import type { RequestHandler } from 'express'
import { getActiveEmployee } from '../modules/auth/auth.service.js'
import { accessCookieName } from '../modules/auth/cookies.js'
import { verifyAccessToken } from '../modules/auth/tokens.js'
import { AppError } from '../utils/AppError.js'

const readCookie = (req: Parameters<RequestHandler>[0], name: string): string | undefined => {
  const value = req.cookies?.[name]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const accessToken = readCookie(req, accessCookieName)

    if (!accessToken) {
      throw new AppError('Authentication required', 401)
    }

    const claims = verifyAccessToken(accessToken)
    req.authUser = await getActiveEmployee(claims.sub)
    next()
  } catch (error) {
    next(error instanceof AppError ? error : new AppError('Authentication required', 401))
  }
}
