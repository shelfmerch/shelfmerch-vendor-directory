import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const generatedSecretKeys = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const

const placeholderSecrets = new Set([
  'change-me',
  'changeme',
  'replace-me',
  'secret',
  'password',
  'jwt_secret',
  'jwt_access_secret',
  'jwt_refresh_secret',
  'development-secret',
  'your-secret-here',
])

export const isWeakSecret = (value: string | undefined): boolean => {
  if (!value) {
    return true
  }

  const trimmed = value.trim()

  if (trimmed.length < 32) {
    return true
  }

  if (placeholderSecrets.has(trimmed.toLowerCase())) {
    return true
  }

  return /^(.)\1+$/.test(trimmed)
}

const upsertEnvLine = (contents: string, key: string, value: string): string => {
  const pattern = new RegExp(`^${key}=.*$`, 'm')

  if (pattern.test(contents)) {
    return contents.replace(pattern, `${key}=${value}`)
  }

  const prefix = contents.length === 0 || contents.endsWith('\n') ? '' : '\n'
  return `${contents}${prefix}${key}=${value}\n`
}

export const ensureDevelopmentSecrets = (envPath: string, source: NodeJS.ProcessEnv): void => {
  const nodeEnv = source.NODE_ENV?.trim() || 'development'

  if (nodeEnv === 'production' || nodeEnv === 'test') {
    return
  }

  const generated = new Map<string, string>()

  for (const key of generatedSecretKeys) {
    const current = source[key]?.trim()

    if (current && current.length >= 32) {
      continue
    }

    const value = randomBytes(48).toString('base64url')
    source[key] = value
    generated.set(key, value)
  }

  if (generated.size === 0 || !existsSync(envPath)) {
    return
  }

  let contents = readFileSync(envPath, 'utf8')

  for (const [key, value] of generated) {
    contents = upsertEnvLine(contents, key, value)
  }

  writeFileSync(envPath, contents, { encoding: 'utf8' })
}
