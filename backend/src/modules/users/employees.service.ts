import { z } from 'zod'
import { AppError } from '../../utils/AppError.js'
import { isEmailAddress, normalizeEmail } from '../../utils/normalize.js'
import { mailIsConfigured, sendMail, type MailDelivery } from '../email/mailer.js'
import {
  buildInvitationEmail,
  buildPasswordResetEmail,
  invitationLink,
  passwordResetLink,
} from '../email/templates.js'
import { PasswordReset } from '../auth/password-reset.model.js'
import { newPasswordSchema } from '../auth/password-policy.js'
import { hashPassword } from '../auth/passwords.js'
import { revokeEmployeeSessions } from '../auth/auth.service.js'
import { createOpaqueToken, hashToken, passwordResetTtlMs } from '../auth/tokens.js'
import { Invitation, invitationTtlMs, type InvitationDocument } from './invitation.model.js'
import { User, type UserRole } from './user.model.js'

const inviteSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().email(),
    role: z.enum(['admin', 'employee']),
  })
  .strict()

const updateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    role: z.enum(['admin', 'employee']).optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.role !== undefined, {
    message: 'Nothing to update',
  })

const statusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict()

const acceptSchema = z
  .object({
    token: z.string().trim().min(20).max(500),
    password: newPasswordSchema,
    confirmPassword: newPasswordSchema,
  })
  .strict()
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  })

const listSchema = z
  .object({
    search: z.string().trim().max(120).optional(),
    role: z.enum(['admin', 'employee']).optional(),
    status: z.enum(['active', 'inactive', 'invited', 'expired', 'revoked']).optional(),
    page: z.preprocess(
      (value) => (value === undefined || value === '' ? undefined : value),
      z.coerce.number().int().min(1).default(1),
    ),
    pageSize: z.preprocess(
      (value) => (value === undefined || value === '' ? undefined : value),
      z.coerce.number().int().min(1).max(100).default(20),
    ),
  })
  .strict()

export type DirectoryStatus = 'active' | 'inactive' | 'invited' | 'expired' | 'revoked'

export type DirectoryEntry = {
  id: string
  kind: 'account' | 'invitation'
  name: string
  email: string
  role: UserRole
  status: DirectoryStatus
  date: string
  delivery: 'sent' | 'failed' | null
}

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const invitationStatus = (invitation: InvitationDocument, now = new Date()): DirectoryStatus => {
  if (invitation.revokedAt) {
    return 'revoked'
  }

  if (invitation.expiresAt.getTime() <= now.getTime()) {
    return 'expired'
  }

  return 'invited'
}

const deliveryOf = (invitation: InvitationDocument): 'sent' | 'failed' => {
  if (invitation.emailSentAt && (!invitation.emailFailedAt || invitation.emailSentAt >= invitation.emailFailedAt)) {
    return 'sent'
  }

  return 'failed'
}

const toInvitationEntry = (invitation: InvitationDocument): DirectoryEntry => ({
  id: invitation._id.toString(),
  kind: 'invitation',
  name: invitation.name,
  email: invitation.email,
  role: invitation.role,
  status: invitationStatus(invitation),
  date: invitation.createdAt.toISOString(),
  delivery: deliveryOf(invitation),
})

const sendInvitationMessage = async (
  invitation: InvitationDocument,
  token: string,
): Promise<MailDelivery> => {
  if (!mailIsConfigured()) {
    await Invitation.updateOne({ _id: invitation._id }, { emailFailedAt: new Date() })
    return { delivered: false }
  }

  const message = buildInvitationEmail({
    name: invitation.name,
    email: invitation.email,
    link: invitationLink(token),
    expiresAt: invitation.expiresAt,
  })
  const result = await sendMail({ to: invitation.email, ...message })
  await Invitation.updateOne(
    { _id: invitation._id },
    result.delivered ? { emailSentAt: new Date() } : { emailFailedAt: new Date() },
  )
  return result
}

const requireEmail = (value: string): string => {
  const email = normalizeEmail(value)

  if (!email || !isEmailAddress(email)) {
    throw new AppError('Email address is invalid', 400)
  }

  return email
}

const assertNoAccount = async (email: string): Promise<void> => {
  const existing = await User.findOne({ email })

  if (existing) {
    throw new AppError('An account with that email already exists.', 409)
  }
}

const assertNoLiveInvitation = async (email: string): Promise<void> => {
  const live = await Invitation.findOne({
    email,
    acceptedAt: null,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })

  if (live) {
    throw new AppError('An invitation is already outstanding for that email.', 409)
  }
}

const releaseExpiredInvitations = async (email: string): Promise<void> => {
  await Invitation.updateMany(
    { email, acceptedAt: null, revokedAt: null, expiresAt: { $lte: new Date() } },
    { revokedAt: new Date() },
  )
}

export const inviteEmployee = async (input: unknown, invitedBy: string) => {
  const parsed = inviteSchema.parse(input)
  const email = requireEmail(parsed.email)
  await assertNoAccount(email)
  await assertNoLiveInvitation(email)
  await releaseExpiredInvitations(email)

  const token = createOpaqueToken()
  let invitation: InvitationDocument

  try {
    invitation = await Invitation.create({
      name: parsed.name,
      email,
      role: parsed.role,
      tokenHash: hashToken(token),
      invitedBy,
      expiresAt: new Date(Date.now() + invitationTtlMs),
      acceptedAt: null,
      revokedAt: null,
      claimedAt: null,
      emailSentAt: null,
      emailFailedAt: null,
    })
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new AppError('An invitation is already outstanding for that email.', 409)
    }

    throw error
  }

  const delivery = await sendInvitationMessage(invitation, token)
  const saved = await Invitation.findById(invitation._id)

  return { entry: toInvitationEntry(saved ?? invitation), delivery, configured: mailIsConfigured() }
}

export const resendInvitation = async (id: string) => {
  const invitation = await findOpenInvitation(id)

  if (invitation.acceptedAt || invitation.revokedAt) {
    throw new AppError('This invitation can no longer be sent.', 409)
  }

  const token = createOpaqueToken()
  invitation.tokenHash = hashToken(token)
  invitation.expiresAt = new Date(Date.now() + invitationTtlMs)
  invitation.claimedAt = null
  await Invitation.updateOne(
    { _id: invitation._id },
    {
      tokenHash: invitation.tokenHash,
      expiresAt: invitation.expiresAt,
      claimedAt: null,
    },
  )
  const delivery = await sendInvitationMessage(invitation, token)
  const saved = await Invitation.findById(invitation._id)

  return { entry: toInvitationEntry(saved ?? invitation), delivery, configured: mailIsConfigured() }
}

export const revokeInvitation = async (id: string): Promise<DirectoryEntry> => {
  const invitation = await findOpenInvitation(id)

  if (invitation.acceptedAt) {
    throw new AppError('This invitation has already been accepted.', 409)
  }

  if (!invitation.revokedAt) {
    invitation.revokedAt = new Date()
    invitation.claimedAt = null
    await Invitation.updateOne(
      { _id: invitation._id },
      { revokedAt: invitation.revokedAt, claimedAt: null },
    )
  }

  return toInvitationEntry(invitation)
}

export const listDirectory = async (query: unknown) => {
  const parsed = listSchema.parse(query)
  const search = parsed.search ? new RegExp(escapeRegex(parsed.search), 'i') : null
  const users = await User.find(search ? { $or: [{ name: search }, { email: search }] } : {}).sort({
    createdAt: -1,
  })
  const invitations = await Invitation.find({
    acceptedAt: null,
    ...(search ? { $or: [{ name: search }, { email: search }] } : {}),
  }).sort({ createdAt: -1 })

  const entries = [
    ...users.map(
      (user): DirectoryEntry => ({
        id: user._id.toString(),
        kind: 'account',
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.isActive ? 'active' : 'inactive',
        date: timestampOf(user),
        delivery: null,
      }),
    ),
    ...invitations.map((invitation) => toInvitationEntry(invitation)),
  ].filter((entry) => {
    if (parsed.role && entry.role !== parsed.role) {
      return false
    }

    if (parsed.status && entry.status !== parsed.status) {
      return false
    }

    return true
  })

  const start = (parsed.page - 1) * parsed.pageSize

  return {
    items: entries.slice(start, start + parsed.pageSize),
    page: parsed.page,
    pageSize: parsed.pageSize,
    total: entries.length,
  }
}

export const updateEmployee = async (id: string, input: unknown, actorId: string): Promise<DirectoryEntry> => {
  const parsed = updateSchema.parse(input)
  const user = await User.findById(id)

  if (!user) {
    throw new AppError('Employee not found', 404)
  }

  if (parsed.role && parsed.role !== user.role) {
    if (actorId === user._id.toString()) {
      throw new AppError('You cannot change your own access.', 403)
    }

    if (user.role === 'admin' && parsed.role !== 'admin' && (await activeAdminCount()) <= 1) {
      throw new AppError('The last active administrator cannot be removed.', 409)
    }

    user.role = parsed.role
  }

  if (parsed.name) {
    user.name = parsed.name
  }

  await user.save()

  return {
    id: user._id.toString(),
    kind: 'account',
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.isActive ? 'active' : 'inactive',
    date: timestampOf(user),
    delivery: null,
  }
}

export const updateEmployeeStatus = async (
  id: string,
  input: unknown,
  actorId: string,
): Promise<DirectoryEntry> => {
  const parsed = statusSchema.parse(input)
  const user = await User.findById(id)

  if (!user) {
    throw new AppError('Employee not found', 404)
  }

  if (!parsed.isActive && user.isActive) {
    if (actorId === user._id.toString()) {
      throw new AppError('You cannot change your own access.', 403)
    }

    if (user.role === 'admin' && (await activeAdminCount()) <= 1) {
      throw new AppError('The last active administrator cannot be removed.', 409)
    }

    user.isActive = false
    await user.save()
    await revokeEmployeeSessions(user._id.toString())
  } else if (parsed.isActive && !user.isActive) {
    user.isActive = true
    await user.save()
  }

  return {
    id: user._id.toString(),
    kind: 'account',
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.isActive ? 'active' : 'inactive',
    date: timestampOf(user),
    delivery: null,
  }
}

export const validateInvitation = async (token: string | undefined) => {
  const invitation = await findByToken(token)

  if (!invitation || invitation.acceptedAt) {
    throw new AppError('This invitation is no longer valid.', 400)
  }

  if (invitation.revokedAt) {
    throw new AppError('This invitation has been revoked.', 400)
  }

  if (invitation.expiresAt.getTime() <= Date.now()) {
    throw new AppError('This invitation has expired.', 400)
  }

  return {
    name: invitation.name,
    email: invitation.email,
    expiresAt: invitation.expiresAt.toISOString(),
  }
}

export const acceptInvitation = async (input: unknown): Promise<{ email: string }> => {
  const parsed = acceptSchema.parse(input)
  const tokenHash = hashToken(parsed.token)
  const claimExpiry = new Date(Date.now() - 60_000)
  const invitation = await Invitation.findOneAndUpdate(
    {
      tokenHash,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
      $or: [{ claimedAt: null }, { claimedAt: { $lt: claimExpiry } }],
    },
    { claimedAt: new Date() },
    { returnDocument: 'after' },
  )

  if (!invitation) {
    const existing = await Invitation.findOne({ tokenHash })

    if (existing?.revokedAt) {
      throw new AppError('This invitation has been revoked.', 400)
    }

    if (existing && existing.expiresAt.getTime() <= Date.now()) {
      throw new AppError('This invitation has expired.', 400)
    }

    throw new AppError('This invitation is no longer valid.', 400)
  }

  try {
    await assertNoAccount(invitation.email)
    const passwordHash = await hashPassword(parsed.password)
    await User.create({
      name: invitation.name,
      email: invitation.email,
      passwordHash,
      role: invitation.role,
      isActive: true,
    })
    await Invitation.updateOne(
      { _id: invitation._id, acceptedAt: null },
      { acceptedAt: new Date(), claimedAt: null },
    )
    return { email: invitation.email }
  } catch (error) {
    await Invitation.updateOne({ _id: invitation._id, acceptedAt: null }, { claimedAt: null })

    if (error instanceof AppError) {
      throw error
    }

    if (isDuplicateKey(error)) {
      throw new AppError('An account with that email already exists.', 409)
    }

    throw error
  }
}

export const deliverPasswordReset = async (
  email: string,
): Promise<{ issued: boolean; delivery: MailDelivery | null }> => {
  const normalized = normalizeEmail(email)

  if (!normalized || !isEmailAddress(normalized)) {
    return { issued: false, delivery: null }
  }

  const user = await User.findOne({ email: normalized, isActive: true })

  if (!user) {
    return { issued: false, delivery: null }
  }

  const token = createOpaqueToken()
  const reset = await PasswordReset.create({
    userId: user._id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + passwordResetTtlMs),
    usedAt: null,
  })

  if (!mailIsConfigured()) {
    return { issued: true, delivery: { delivered: false } }
  }

  const message = buildPasswordResetEmail({
    name: user.name,
    email: user.email,
    link: passwordResetLink(token),
    expiresAt: reset.expiresAt,
  })
  const delivery = await sendMail({ to: user.email, ...message })

  if (!delivery.delivered) {
    console.error('Password reset email could not be sent.')
  }

  return { issued: true, delivery }
}

const activeAdminCount = async (): Promise<number> =>
  User.countDocuments({ role: 'admin', isActive: true })

const findOpenInvitation = async (id: string): Promise<InvitationDocument> => {
  if (!/^[a-f\d]{24}$/i.test(id)) {
    throw new AppError('Invitation not found', 404)
  }

  const invitation = await Invitation.findById(id)

  if (!invitation || invitation.acceptedAt) {
    throw new AppError('Invitation not found', 404)
  }

  return invitation
}

const findByToken = async (token: string | undefined): Promise<InvitationDocument | null> => {
  if (!token || token.length < 20) {
    return null
  }

  return Invitation.findOne({ tokenHash: hashToken(token) })
}

const isDuplicateKey = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 11000

const timestampOf = (user: { createdAt?: Date }): string =>
  (user.createdAt ?? new Date()).toISOString()

export const invitationDeliveryResponse = (result: {
  entry: DirectoryEntry
  delivery: MailDelivery
  configured: boolean
}): { status: number; body: { success: boolean; message: string; data: DirectoryEntry } } => {
  if (!result.configured) {
    return {
      status: 503,
      body: {
        success: false,
        message: 'Email delivery is not configured.',
        data: result.entry,
      },
    }
  }

  if (!result.delivery.delivered) {
    return {
      status: 502,
      body: {
        success: false,
        message: 'The invitation was saved, but the email could not be sent.',
        data: result.entry,
      },
    }
  }

  return {
    status: 201,
    body: {
      success: true,
      message: 'Invitation sent',
      data: result.entry,
    },
  }
}
