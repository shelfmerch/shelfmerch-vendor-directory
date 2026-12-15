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

const phoneListSeparator = /\s*(?:,|;|\/|&|\n|\bor\b|\band\b)\s*/i

export const phoneListParts = (value: string): string[] =>
  value
    .trim()
    .split(phoneListSeparator)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)

export const isPhoneList = (value: string, maxLength = 200): boolean => {
  const trimmed = value.trim()

  if (trimmed.length === 0 || trimmed.length > maxLength) {
    return false
  }

  const parts = phoneListParts(trimmed)
  return parts.length > 0 && parts.length <= 6 && parts.every(isInternationalPhoneNumber)
}

export const phoneDigitKeys = (value: string | undefined): string[] => {
  if (!value?.trim()) {
    return []
  }

  return [
    ...new Set(
      phoneListParts(value)
        .map((part) => part.replace(/\D/g, ''))
        .filter((digits) => digits.length >= 7),
    ),
  ]
}

export const normalizeCategoryName = (name: string): string =>
  name.trim().replace(/\s+/g, ' ').toLowerCase()
