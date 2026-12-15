import { z } from 'zod'
import { isWeakSecret } from './secrets.js'
import { databaseNameError, type AppEnvironment } from './mongo-uri.js'

const emptyToUndefined = (value: unknown): unknown => {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined
  }

  return value
}

const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional())

const mongoUri = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .refine(
      (value) => value.startsWith('mongodb://') || value.startsWith('mongodb+srv://'),
      'Must be a MongoDB connection string',
    )
    .optional(),
)

export const envSchema = z
  .object({
    NODE_ENV: z.preprocess(
      emptyToUndefined,
      z.enum(['development', 'test', 'production']).default('development'),
    ),
    PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(65535).default(4000)),
    CLIENT_ORIGIN: z.preprocess(
      emptyToUndefined,
      z.string().url().default('http://localhost:5173'),
    ),
    MONGODB_URI: mongoUri,
    JWT_SECRET: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
    JWT_EXPIRES_IN: optionalString,
    JWT_ACCESS_SECRET: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
    JWT_REFRESH_SECRET: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
    JWT_ACCESS_EXPIRY: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .regex(/^[1-9]\d*[smhd]$/, 'Must be a duration such as 15m or 7d')
        .default('15m'),
    ),
    JWT_REFRESH_EXPIRY: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .regex(/^[1-9]\d*[smhd]$/, 'Must be a duration such as 15m or 7d')
        .default('7d'),
    ),
    COOKIE_SECURE: z.preprocess((value) => {
      if (value === undefined || value === '') {
        return undefined
      }

      if (value === true || value === 'true') {
        return true
      }

      if (value === false || value === 'false') {
        return false
      }

      return value
    }, z.boolean().optional()),
    FRONTEND_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
    APP_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
    EMAIL_SERVICE: z.preprocess(emptyToUndefined, z.string().min(1).default('gmail')),
    EMAIL_USER: optionalString,
    EMAIL_PASSWORD: optionalString,
    EMAIL_FROM: optionalString,
    EMAIL_HOST: optionalString,
    EMAIL_PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(65535).optional()),
    EMAIL_SECURE: z.preprocess((value) => {
      if (value === undefined || value === '') {
        return undefined
      }

      if (value === true || value === 'true') {
        return true
      }

      if (value === false || value === 'false') {
        return false
      }

      return value
    }, z.boolean().optional()),
    AWS_REGION: optionalString,
    AWS_S3_BUCKET: optionalString,
    AWS_ACCESS_KEY_ID: optionalString,
    AWS_SECRET_ACCESS_KEY: optionalString,
    AWS_SESSION_TOKEN: optionalString,
    S3_MAX_FILE_SIZE_MB: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(50).default(50),
    ),
    BANK_DETAILS_KEY: optionalString,
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === 'production' && !value.MONGODB_URI) {
      context.addIssue({
        code: 'custom',
        path: ['MONGODB_URI'],
        message: 'Required in production',
      })
    }

    if (value.NODE_ENV === 'production' && isWeakSecret(value.JWT_ACCESS_SECRET)) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'A strong secret is required in production',
      })
    }

    if (value.NODE_ENV === 'production' && isWeakSecret(value.JWT_REFRESH_SECRET)) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_REFRESH_SECRET'],
        message: 'A strong secret is required in production',
      })
    }

    if (
      value.JWT_ACCESS_SECRET &&
      value.JWT_REFRESH_SECRET &&
      value.JWT_ACCESS_SECRET === value.JWT_REFRESH_SECRET
    ) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_REFRESH_SECRET'],
        message: 'Must be different from JWT_ACCESS_SECRET',
      })
    }

    if (Boolean(value.EMAIL_USER) !== Boolean(value.EMAIL_PASSWORD)) {
      context.addIssue({
        code: 'custom',
        path: ['EMAIL_USER'],
        message: 'EMAIL_USER and EMAIL_PASSWORD must both be set',
      })
    }

    if (Boolean(value.AWS_ACCESS_KEY_ID) !== Boolean(value.AWS_SECRET_ACCESS_KEY)) {
      context.addIssue({
        code: 'custom',
        path: ['AWS_SECRET_ACCESS_KEY'],
        message: 'AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must both be set',
      })
    }

    if (value.AWS_SESSION_TOKEN && !value.AWS_ACCESS_KEY_ID) {
      context.addIssue({
        code: 'custom',
        path: ['AWS_SESSION_TOKEN'],
        message: 'AWS_SESSION_TOKEN requires access key credentials',
      })
    }

    if (value.BANK_DETAILS_KEY) {
      const key = Buffer.from(value.BANK_DETAILS_KEY, 'base64')
      const reused =
        value.BANK_DETAILS_KEY === value.JWT_ACCESS_SECRET ||
        value.BANK_DETAILS_KEY === value.JWT_REFRESH_SECRET ||
        value.BANK_DETAILS_KEY === value.JWT_SECRET

      if (key.length !== 32 || reused) {
        context.addIssue({
          code: 'custom',
          path: ['BANK_DETAILS_KEY'],
          message: 'Must be a 32-byte key encoded in base64, and must not reuse a JWT secret',
        })
      }
    }

    if (!value.MONGODB_URI) {
      return
    }

    const message = databaseNameError(value.MONGODB_URI, value.NODE_ENV as AppEnvironment)

    if (message) {
      context.addIssue({
        code: 'custom',
        path: ['MONGODB_URI'],
        message,
      })
    }
  })

export const formatEnvError = (error: z.ZodError): string =>
  error.issues.map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`).join('\n')

export const parseEnv = (source: NodeJS.ProcessEnv) => {
  const parsed = envSchema.safeParse(source)

  if (!parsed.success) {
    throw new Error(`Invalid environment configuration:\n${formatEnvError(parsed.error)}`)
  }

  return {
    ...parsed.data,
    frontendUrl: parsed.data.FRONTEND_URL ?? parsed.data.CLIENT_ORIGIN,
    appUrl: parsed.data.APP_URL ?? parsed.data.FRONTEND_URL ?? parsed.data.CLIENT_ORIGIN,
    cookieSecure: parsed.data.COOKIE_SECURE ?? parsed.data.NODE_ENV === 'production',
    emailSecure: parsed.data.EMAIL_SECURE ?? false,
  }
}
