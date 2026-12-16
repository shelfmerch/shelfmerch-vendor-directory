/** Minimum length for newly set passwords (invitation accept and reset). */
export const minPasswordLength = 6
export const maxPasswordLength = 200

export const passwordPolicyMessage = `Use at least ${minPasswordLength} characters.`

export const isPasswordLongEnough = (password: string): boolean =>
  password.length >= minPasswordLength
