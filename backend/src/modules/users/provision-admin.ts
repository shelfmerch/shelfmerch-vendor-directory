import { developmentDatabaseName, testDatabaseName } from '../../config/mongo-uri.js'
import { AppError } from '../../utils/AppError.js'
import { normalizeEmail } from '../../utils/normalize.js'
import { adminProvisionSchema } from '../auth/auth.schemas.js'
import { hashPassword } from '../auth/passwords.js'
import { User } from './user.model.js'

const allowedDatabases = new Set([developmentDatabaseName, testDatabaseName])

export const provisionInitialAdmin = async (
  input: unknown,
  databaseName: string | undefined,
): Promise<void> => {
  if (!databaseName || !allowedDatabases.has(databaseName)) {
    throw new AppError(
      'Refusing to create an administrator outside the vendor directory databases.',
      400,
    )
  }

  const parsed = adminProvisionSchema.parse(input)
  const email = normalizeEmail(parsed.email)

  if (!email) {
    throw new AppError('Email address is invalid', 400)
  }

  const existing = await User.findOne({ email })

  if (existing) {
    throw new AppError('An account with that email already exists.', 409)
  }

  const passwordHash = await hashPassword(parsed.password)

  await User.create({
    name: parsed.name,
    email,
    passwordHash,
    role: 'admin',
    isActive: true,
  })
}
