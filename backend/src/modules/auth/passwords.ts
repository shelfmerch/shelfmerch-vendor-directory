import { randomBytes } from 'node:crypto'
import argon2 from 'argon2'

const argon2Options = {
  type: argon2.argon2id,
} as const

let dummyHash: Promise<string> | undefined

const getDummyHash = (): Promise<string> => {
  dummyHash ??= argon2.hash(randomBytes(32).toString('hex'), argon2Options)
  return dummyHash
}

export const hashPassword = (password: string): Promise<string> =>
  argon2.hash(password, argon2Options)

export const verifyPassword = async (passwordHash: string, password: string): Promise<boolean> => {
  try {
    return await argon2.verify(passwordHash, password)
  } catch {
    return false
  }
}

export const verifyAgainstDummyPassword = async (password: string): Promise<void> => {
  await verifyPassword(await getDummyHash(), password)
}
