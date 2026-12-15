export const developmentDatabaseName = 'shelfmerch_vendors_dev'
export const testDatabaseName = 'shelfmerch_vendors_test'
export const productionDatabaseName = 'shelfmerch_vendors'

const allowedDatabaseNames = {
  development: [developmentDatabaseName],
  test: [testDatabaseName],
  production: [productionDatabaseName],
} as const

export type AppEnvironment = keyof typeof allowedDatabaseNames

export const readDatabaseName = (uri: string): string | undefined => {
  if (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://')) {
    return undefined
  }

  const withoutScheme = uri.replace(/^mongodb(?:\+srv)?:\/\//, '')
  const at = withoutScheme.lastIndexOf('@')
  const authorityAndRest = at >= 0 ? withoutScheme.slice(at + 1) : withoutScheme
  const slash = authorityAndRest.indexOf('/')

  if (slash === -1) {
    return undefined
  }

  const name = authorityAndRest.slice(slash + 1).split('?')[0] ?? ''

  if (name.length === 0) {
    return undefined
  }

  try {
    return decodeURIComponent(name)
  } catch {
    return undefined
  }
}

export const databaseNameError = (uri: string, nodeEnv: AppEnvironment): string | undefined => {
  const name = readDatabaseName(uri)
  const allowed: readonly string[] = allowedDatabaseNames[nodeEnv]

  if (!name || !allowed.includes(name)) {
    return `Database name must be ${allowed.join(' or ')}`
  }

  return undefined
}

export const redactConnectionString = (value: string): string =>
  value.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[redacted]')
