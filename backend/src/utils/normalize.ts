const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const normalizeOptionalText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined
  }

  const trimmed = value.trim()
  return trimmed.length === 0 ? undefined : trimmed
}

export const normalizeEmail = (value: unknown): string | undefined => {
  const trimmed = normalizeOptionalText(value)
  return trimmed?.toLowerCase()
}

export const isEmailAddress = (value: string): boolean => emailPattern.test(value)

export const isInternationalPhoneNumber = (value: string): boolean => {
  const trimmed = value.trim()

  if (!/^\+?[0-9\s().-]+$/.test(trimmed)) {
    return false
  }

  const digits = trimmed.replace(/\D/g, '')
  return digits.length >= 7 && digits.length <= 15
}

export const normalizeCategoryName = (name: string): string =>
  name.trim().replace(/\s+/g, ' ').toLowerCase()
