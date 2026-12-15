import { createHash, randomBytes } from 'node:crypto'
import jwt, { type SignOptions } from 'jsonwebtoken'
import { env } from '../../config/env.js'
import { AppError } from '../../utils/AppError.js'
import type { UserRole } from '../users/user.model.js'

const expiryUnits = {
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
} as const

export const passwordResetTtlMs = 30 * 60 * 1000

export const expiryToMs = (value: string): number => {
  const match = /^([1-9]\d*)([smhd])$/.exec(value)
  const amount = match?.[1]
  const unit = match?.[2]

  if (!amount || !unit || !(unit in expiryUnits)) {
    throw new AppError('Authentication is not configured', 500)
  }

  return Number(amount) * expiryUnits[unit as keyof typeof expiryUnits]
}

const requireSecret = (value: string | undefined): string => {
  if (!value) {
    throw new AppError('Authentication is not configured', 500)
  }

  return value
}

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

export const createOpaqueToken = (): string => randomBytes(32).toString('base64url')

export const signAccessToken = (userId: string, role: UserRole): string => {
  const options: SignOptions = {
    subject: userId,
    expiresIn: env.JWT_ACCESS_EXPIRY as SignOptions['expiresIn'],
  }

  return jwt.sign({ role, typ: 'access' }, requireSecret(env.JWT_ACCESS_SECRET), options)
}

export const verifyAccessToken = (token: string): { sub: string; role: UserRole } => {
  try {
    const decoded = jwt.verify(token, requireSecret(env.JWT_ACCESS_SECRET))

    if (
      typeof decoded === 'string' ||
      decoded.typ !== 'access' ||
      typeof decoded.sub !== 'string'
    ) {
      throw new AppError('Authentication required', 401)
    }

    if (decoded.role !== 'admin' && decoded.role !== 'employee') {
      throw new AppError('Authentication required', 401)
    }

    return { sub: decoded.sub, role: decoded.role }
  } catch (error) {
    if (error instanceof AppError) {
      throw error
    }

    throw new AppError('Authentication required', 401)
  }
}
