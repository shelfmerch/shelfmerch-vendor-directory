import { z } from 'zod'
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
    AWS_REGION: optionalString,
    AWS_S3_BUCKET: optionalString,
    AWS_ACCESS_KEY_ID: optionalString,
    AWS_SECRET_ACCESS_KEY: optionalString,
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === 'production' && !value.MONGODB_URI) {
      context.addIssue({
        code: 'custom',
        path: ['MONGODB_URI'],
        message: 'Required in production',
      })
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

  return parsed.data
}
