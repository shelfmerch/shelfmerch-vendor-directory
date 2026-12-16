import { isInternationalPhone } from '@/lib/vendor-form'

const phoneListSeparator = /\s*(?:,|;|\/|&|\n|\bor\b|\band\b)\s*/i

export const firstValidPhone = (value: string): string | null =>
  value
    .split(phoneListSeparator)
    .map((part) => part.trim())
    .find((part) => isInternationalPhone(part)) ?? null

/**
 * Digits for tel: and https://wa.me.
 * A leading + already includes the country code. A leading 00 is an international
 * dialing prefix and is removed, leaving the country code that follows it.
 * A parenthetical trunk zero, as in +44 (0) 20..., is removed only then.
 * No country code is added when the number does not include one.
 */
const dialDigits = (part: string): { digits: string; international: boolean } | null => {
  const trimmed = part.trim()
  const compact = trimmed.replace(/[^\d+]/g, '')
  const international = trimmed.startsWith('+') || (!trimmed.startsWith('+') && compact.startsWith('00'))
  const source = international ? trimmed.replace(/\(\s*0\s*\)/g, '') : trimmed
  let digits = source.replace(/\D/g, '')

  if (international && !trimmed.startsWith('+')) {
    digits = digits.slice(2)
  }

  if (digits.length < 7 || digits.length > 15) {
    return null
  }

  return { digits, international }
}

export const contactLinks = (
  value: string | null | undefined,
): { call: string | null; whatsapp: string | null } => {
  if (!value?.trim()) {
    return { call: null, whatsapp: null }
  }

  const part = firstValidPhone(value)
  const dial = part ? dialDigits(part) : null

  if (!dial) {
    return { call: null, whatsapp: null }
  }

  return {
    call: dial.international ? `tel:+${dial.digits}` : `tel:${dial.digits}`,
    whatsapp: `https://wa.me/${dial.digits}`,
  }
}
