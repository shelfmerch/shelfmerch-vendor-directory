import { env } from '../../config/env.js'
import { AppError } from '../../utils/AppError.js'
import { isEmailAddress, normalizeEmail } from '../../utils/normalize.js'
import { User } from '../users/user.model.js'
import type { EmployeeProfile } from './auth.types.js'
import { PasswordReset } from './password-reset.model.js'
import { hashPassword, verifyAgainstDummyPassword, verifyPassword } from './passwords.js'
import { Session } from './session.model.js'
import {
  createOpaqueToken,
  expiryToMs,
  hashToken,
  passwordResetTtlMs,
  signAccessToken,
} from './tokens.js'

const invalidCredentials = 'Invalid email or password'
const resetUnavailable = 'Reset link is invalid or has expired'

export const passwordResetDelivery = 'pending' as const

export const passwordResetResponseMessage =
  'If an account exists for that email, reset instructions will be sent once email delivery is configured.'

type EmployeeRecord = {
  _id: { toString(): string }
  name: string
  email: string
  role: 'admin' | 'employee'
  isActive: boolean
  passwordHash?: string
}

export const toEmployeeProfile = (user: EmployeeRecord): EmployeeProfile => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
})

const findEmployeeByEmail = async (email: string): Promise<EmployeeRecord | null> => {
  const normalized = normalizeEmail(email)

  if (!normalized || !isEmailAddress(normalized)) {
    return null
  }

  return User.findOne({ email: normalized }).select('+passwordHash')
}

export const loginEmployee = async (
  email: string,
  password: string,
): Promise<{ profile: EmployeeProfile; accessToken: string; refreshToken: string }> => {
  const user = await findEmployeeByEmail(email)

  if (!user?.passwordHash) {
    await verifyAgainstDummyPassword(password)
    throw new AppError(invalidCredentials, 401)
  }

  const passwordMatches = await verifyPassword(user.passwordHash, password)

  if (!passwordMatches || !user.isActive) {
    throw new AppError(invalidCredentials, 401)
  }

  const refreshToken = await createSession(user._id.toString())

  return {
    profile: toEmployeeProfile(user),
    accessToken: signAccessToken(user._id.toString(), user.role),
    refreshToken,
  }
}

const createSession = async (userId: string): Promise<string> => {
  const refreshToken = createOpaqueToken()

  await Session.create({
    userId,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + expiryToMs(env.JWT_REFRESH_EXPIRY)),
    revokedAt: null,
  })

  return refreshToken
}

export const rotateRefreshSession = async (
  refreshToken: string | undefined,
): Promise<{ profile: EmployeeProfile; accessToken: string; refreshToken: string }> => {
  if (!refreshToken) {
    throw new AppError('Authentication required', 401)
  }

  const session = await Session.findOneAndUpdate(
    {
      tokenHash: hashToken(refreshToken),
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { revokedAt: new Date() },
    { returnDocument: 'after' },
  )

  if (!session) {
    throw new AppError('Authentication required', 401)
  }

  const user = await User.findById(session.userId)

  if (!user || !user.isActive) {
    throw new AppError('Authentication required', 401)
  }

  const nextRefreshToken = await createSession(user._id.toString())

  return {
    profile: toEmployeeProfile(user),
    accessToken: signAccessToken(user._id.toString(), user.role),
    refreshToken: nextRefreshToken,
  }
}

export const revokeRefreshSession = async (refreshToken: string | undefined): Promise<void> => {
  if (!refreshToken) {
    return
  }

  await Session.updateOne(
    { tokenHash: hashToken(refreshToken), revokedAt: null },
    { revokedAt: new Date() },
  )
}

export const revokeEmployeeSessions = async (userId: string): Promise<void> => {
  await Session.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() })
}

export const getActiveEmployee = async (userId: string): Promise<EmployeeProfile> => {
  const user = await User.findById(userId)

  if (!user || !user.isActive) {
    throw new AppError('Authentication required', 401)
  }

  return toEmployeeProfile(user)
}

export const issuePasswordReset = async (email: string): Promise<{ token: string } | null> => {
  const normalized = normalizeEmail(email)

  if (!normalized || !isEmailAddress(normalized)) {
    return null
  }

  const user = await User.findOne({ email: normalized, isActive: true })

  if (!user) {
    return null
  }

  const token = createOpaqueToken()

  await PasswordReset.create({
    userId: user._id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + passwordResetTtlMs),
    usedAt: null,
  })

  return { token }
}

export const resetEmployeePassword = async (token: string, password: string): Promise<void> => {
  const reset = await PasswordReset.findOneAndUpdate(
    {
      tokenHash: hashToken(token),
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { usedAt: new Date() },
    { returnDocument: 'after' },
  )

  if (!reset) {
    throw new AppError(resetUnavailable, 400)
  }

  const passwordHash = await hashPassword(password)
  await User.updateOne({ _id: reset.userId }, { $set: { passwordHash } })
  await revokeEmployeeSessions(reset.userId.toString())
}
