import { z } from 'zod'
import { newPasswordSchema } from './password-policy.js'

export const loginSchema = z
  .object({
    email: z.string().trim().email(),
    password: z.string().min(1).max(200),
  })
  .strict()

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email(),
  })
  .strict()

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(20).max(500),
    password: newPasswordSchema,
  })
  .strict()

export const adminProvisionSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().email(),
    password: newPasswordSchema,
  })
  .strict()
