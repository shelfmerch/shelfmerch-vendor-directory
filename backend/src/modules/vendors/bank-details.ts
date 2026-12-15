import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { env } from '../../config/env.js'

const algorithm = 'aes-256-gcm'
const version = 'v1'
let keyOverride: string | null | undefined

export const useBankDetailsKey = (key: string | null | undefined): void => {
  keyOverride = key
}

const configuredKey = (): string | undefined => (keyOverride === undefined ? env.BANK_DETAILS_KEY : keyOverride ?? undefined)

export const bankDetailsKeyConfigured = (): boolean => keyBytes() !== null

const keyBytes = (): Buffer | null => {
  const value = configuredKey()

  if (!value) {
    return null
  }

  const key = Buffer.from(value, 'base64')

  if (key.length !== 32) {
    return null
  }

  return key
}

export const encryptBankDetails = (value: string): string => {
  const key = keyBytes()

  if (!key) {
    throw new Error('Bank detail storage is not configured.')
  }

  const iv = randomBytes(12)
  const cipher = createCipheriv(algorithm, key, iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()

  return [version, iv.toString('base64'), tag.toString('base64'), encrypted.toString('base64')].join(':')
}

export const decryptBankDetails = (stored: string | undefined): string | null => {
  if (!stored) {
    return null
  }

  const key = keyBytes()
  const [format, ivText, tagText, encryptedText] = stored.split(':')

  if (!key || format !== version || !ivText || !tagText || !encryptedText) {
    return null
  }

  try {
    const decipher = createDecipheriv(algorithm, key, Buffer.from(ivText, 'base64'))
    decipher.setAuthTag(Buffer.from(tagText, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(encryptedText, 'base64')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
