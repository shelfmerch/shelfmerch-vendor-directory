import { z } from 'zod'

/** Minimum length for newly set passwords (invitation accept, reset, admin create). */
export const minPasswordLength = 6
export const maxPasswordLength = 200

export const passwordPolicyMessage = `Use at least ${minPasswordLength} characters.`

export const newPasswordSchema = z
  .string()
  .min(minPasswordLength, passwordPolicyMessage)
  .max(maxPasswordLength)
