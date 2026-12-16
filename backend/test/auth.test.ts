import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import type { RequestHandler } from 'express'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { createApp } from '../src/app.js'
import { disableOutboundMail } from '../src/modules/email/mailer.js'

disableOutboundMail()
import { parseEnv } from '../src/config/env-schema.js'
import { env } from '../src/config/env.js'
import { ensureDevelopmentSecrets, isWeakSecret } from '../src/config/secrets.js'
import { testDatabaseName } from '../src/config/mongo-uri.js'
import { requirePermission, requireRole } from '../src/middleware/authorize.js'
import { authCookieOptions } from '../src/modules/auth/cookies.js'
import { PasswordReset } from '../src/modules/auth/password-reset.model.js'
import { Session } from '../src/modules/auth/session.model.js'
import { createOpaqueToken, hashToken } from '../src/modules/auth/tokens.js'
import { hashPassword } from '../src/modules/auth/passwords.js'
import { issuePasswordReset } from '../src/modules/auth/auth.service.js'
import { User } from '../src/modules/users/user.model.js'
import { provisionInitialAdmin } from '../src/modules/users/provision-admin.js'
import { AppError } from '../src/utils/AppError.js'
import { redactSensitive } from '../src/utils/redact.js'

const employeePassword = 'employee-password-1'
const adminPassword = 'admin-password-123'
const strongAccessSecret = 'access-secret-value-that-is-long-enough'
const strongRefreshSecret = 'refresh-secret-value-that-is-long-enough'

type ApiBody = {
  success?: boolean
  message?: string
  data?: {
    id?: string
    name?: string
    email?: string
    role?: string
    csrfToken?: string
    delivery?: string
    passwordHash?: string
  }
}

const cookieJar = () => new Map<string, string>()

const storeCookies = (jar: Map<string, string>, response: Response): void => {
  for (const cookie of response.headers.getSetCookie()) {
    const [pair, ...attributes] = cookie.split(';').map((part) => part.trim())
    const separator = pair?.indexOf('=') ?? -1

    if (!pair || separator <= 0) {
      continue
    }

    const name = pair.slice(0, separator)
    const value = pair.slice(separator + 1)
    const expired = attributes.some(
      (attribute) =>
        attribute.toLowerCase().startsWith('max-age=0') ||
        (attribute.toLowerCase().startsWith('expires=') && attribute.includes('1970')),
    )

    if (expired || value.length === 0) {
      jar.delete(name)
    } else {
      jar.set(name, value)
    }
  }
}

const send = async (
  baseUrl: string,
  jar: Map<string, string>,
  requestPath: string,
  options: {
    method?: string
    body?: unknown
    csrf?: boolean
    csrfToken?: string
  } = {},
): Promise<{ status: number; body: ApiBody; cookies: string[] }> => {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = { Accept: 'application/json' }
  const cookie = [...jar.entries()].map(([name, value]) => `${name}=${value}`).join('; ')

  if (cookie) {
    headers.Cookie = cookie
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (options.csrf !== false && method !== 'GET' && method !== 'HEAD') {
    const token = options.csrfToken ?? jar.get('csrf_token')

    if (token) {
      headers['X-CSRF-Token'] = token
    }
  }

  const response = await fetch(`${baseUrl}${requestPath}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
  const cookies = response.headers.getSetCookie()
  storeCookies(jar, response)
  const text = await response.text()

  return {
    status: response.status,
    body: text ? (JSON.parse(text) as ApiBody) : {},
    cookies,
  }
}

const prepareCsrf = async (baseUrl: string, jar: Map<string, string>): Promise<void> => {
  const response = await send(baseUrl, jar, '/api/v1/auth/csrf')
  assert.equal(response.status, 200)
  assert.equal(typeof response.body.data?.csrfToken, 'string')
}

const login = async (
  baseUrl: string,
  jar: Map<string, string>,
  email: string,
  password: string,
  extra: Record<string, unknown> = {},
) => {
  await prepareCsrf(baseUrl, jar)
  return send(baseUrl, jar, '/api/v1/auth/login', {
    method: 'POST',
    body: { email, password, ...extra },
  })
}

describe('authentication configuration', () => {
  it('rejects missing, weak, and identical production secrets', () => {
    const productionUri = 'mongodb://127.0.0.1:27017/shelfmerch_vendors'

    assert.throws(
      () => parseEnv({ NODE_ENV: 'production', MONGODB_URI: productionUri }),
      /JWT_ACCESS_SECRET: A strong secret is required in production/,
    )
    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: 'production',
          MONGODB_URI: productionUri,
          JWT_ACCESS_SECRET: 'a'.repeat(40),
          JWT_REFRESH_SECRET: strongRefreshSecret,
        }),
      /JWT_ACCESS_SECRET: A strong secret is required in production/,
    )
    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: 'production',
          MONGODB_URI: productionUri,
          JWT_ACCESS_SECRET: strongAccessSecret,
          JWT_REFRESH_SECRET: strongAccessSecret,
        }),
      /Must be different from JWT_ACCESS_SECRET/,
    )
    assert.equal(isWeakSecret(undefined), true)
    assert.equal(isWeakSecret(strongAccessSecret), false)

    const configured = parseEnv({
      NODE_ENV: 'production',
      MONGODB_URI: productionUri,
      JWT_ACCESS_SECRET: strongAccessSecret,
      JWT_REFRESH_SECRET: strongRefreshSecret,
    })
    assert.equal(configured.cookieSecure, true)
    assert.equal(configured.JWT_ACCESS_EXPIRY, '15m')
    assert.equal(configured.JWT_REFRESH_EXPIRY, '7d')
    assert.equal(configured.frontendUrl, 'http://localhost:5173')
  })

  it('adds missing development secrets without rewriting the MongoDB URI', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'vendor-directory-env-'))
    const envPath = path.join(directory, '.env')
    const mongoLine = 'MONGODB_URI=mongodb://127.0.0.1:27017/shelfmerch_vendors_dev'
    writeFileSync(envPath, `${mongoLine}\n`, 'utf8')
    const source: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/shelfmerch_vendors_dev',
    }

    try {
      ensureDevelopmentSecrets(envPath, source)
      const contents = readFileSync(envPath, 'utf8')
      const lines = contents.split(/\r?\n/)
      const mongoLines = lines.filter((line) => line.startsWith('MONGODB_URI='))
      const accessLine = lines.find((line) => line.startsWith('JWT_ACCESS_SECRET='))
      const refreshLine = lines.find((line) => line.startsWith('JWT_REFRESH_SECRET='))

      assert.deepEqual(mongoLines, [mongoLine])
      assert.equal(
        accessLine !== undefined && accessLine.length >= 'JWT_ACCESS_SECRET='.length + 32,
        true,
      )
      assert.equal(
        refreshLine !== undefined && refreshLine.length >= 'JWT_REFRESH_SECRET='.length + 32,
        true,
      )
      assert.equal(source.JWT_ACCESS_SECRET === source.JWT_REFRESH_SECRET, false)
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('redacts secrets and builds secure cookie options', () => {
    const redacted = redactSensitive(
      'mongodb://user:secret@127.0.0.1/shelfmerch_vendors_test password=hunter2 token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.signaturevalue',
    )

    assert.equal(redacted.includes('mongodb://'), false)
    assert.equal(redacted.includes('hunter2'), false)
    assert.equal(redacted.includes('eyJhbGci'), false)

    const secure = authCookieOptions(true, 1000, '/api/v1/auth')
    assert.equal(secure.httpOnly, true)
    assert.equal(secure.secure, true)
    assert.equal(secure.sameSite, 'lax')
    assert.equal(secure.path, '/api/v1/auth')
  })

  it('rejects invalid initial administrator input before saving', async () => {
    await assert.rejects(
      () =>
        provisionInitialAdmin(
          { name: 'Ada', email: 'ada@example.com', password: 'long-enough-password' },
          'shelfmerch_staging',
        ),
      /outside the vendor directory databases/,
    )
    await assert.rejects(
      () =>
        provisionInitialAdmin(
          { name: 'Ada', email: 'ada@example.com', password: '12345', role: 'employee' },
          testDatabaseName,
        ),
      (error: unknown) => error instanceof Error && error.name === 'ZodError',
    )
    await assert.rejects(
      () =>
        provisionInitialAdmin(
          { name: 'Ada', email: 'ada@example.com', password: 'short', role: 'employee' },
          testDatabaseName,
        ),
      (error: unknown) => error instanceof Error && error.name === 'ZodError',
    )
  })

  it('accepts a six-character administrator password and rejects five characters', async () => {
    const { adminProvisionSchema } = await import('../src/modules/auth/auth.schemas.js')
    assert.equal(adminProvisionSchema.safeParse({
      name: 'Ada',
      email: 'ada@example.com',
      password: '12345',
    }).success, false)
    assert.equal(adminProvisionSchema.safeParse({
      name: 'Ada',
      email: 'ada@example.com',
      password: '123456',
    }).success, true)
    assert.equal(adminProvisionSchema.safeParse({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'abc!@#longer',
    }).success, true)
  })
})

describe('authentication http', { concurrency: false }, () => {
  let memory: MongoMemoryServer
  let baseUrl = ''
  let server: ReturnType<ReturnType<typeof createApp>['listen']>
  let employeeId = ''

  before(async () => {
    memory = await MongoMemoryServer.create({
      instance: { dbName: testDatabaseName },
    })
    await mongoose.connect(memory.getUri(), {
      dbName: testDatabaseName,
      autoIndex: true,
      serverSelectionTimeoutMS: 10000,
    })

    if (mongoose.connection.name !== testDatabaseName) {
      throw new Error('Refusing to run authentication tests outside the isolated test database')
    }

    const employee = await User.create({
      name: 'Employee Example',
      email: 'Employee@Example.com',
      passwordHash: await hashPassword(employeePassword),
      role: 'employee',
      isActive: true,
    })
    employeeId = employee._id.toString()
    await User.create({
      name: 'Admin Example',
      email: 'admin@example.com',
      passwordHash: await hashPassword(adminPassword),
      role: 'admin',
      isActive: true,
    })
    await User.create({
      name: 'Inactive Example',
      email: 'inactive@example.com',
      passwordHash: await hashPassword(employeePassword),
      role: 'employee',
      isActive: false,
    })
    await User.create({
      name: 'Reset Example',
      email: 'reset@example.com',
      passwordHash: await hashPassword(employeePassword),
      role: 'employee',
      isActive: true,
    })

    const app = createApp()
    server = app.listen(0)
    await once(server, 'listening')
    const address = server.address() as AddressInfo
    baseUrl = `http://127.0.0.1:${address.port}`
  })

  after(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error)
            return
          }
          resolve()
        })
      })
    }

    await mongoose.disconnect()

    if (memory) {
      await memory.stop()
    }
  })

  it('logs in with a normalized email and keeps tokens out of the response', async () => {
    const jar = cookieJar()
    const response = await login(baseUrl, jar, 'EMPLOYEE@example.com', employeePassword)
    const serialized = JSON.stringify(response.body)
    const accessCookie = response.cookies.find((cookie) => cookie.startsWith('access_token='))
    const refreshCookie = response.cookies.find((cookie) => cookie.startsWith('refresh_token='))

    assert.equal(response.status, 200)
    assert.equal(response.body.success, true)
    assert.equal(response.body.message, 'Login successful')
    assert.equal(response.body.data?.email, 'employee@example.com')
    assert.equal(response.body.data?.role, 'employee')
    assert.equal(response.body.data?.name, 'Employee Example')
    assert.equal(serialized.includes('passwordHash'), false)
    assert.equal(serialized.includes(employeePassword), false)
    assert.equal(serialized.includes(jar.get('access_token') ?? 'missing-access-token'), false)
    assert.equal(serialized.includes(jar.get('refresh_token') ?? 'missing-refresh-token'), false)
    assert.match(accessCookie ?? '', /HttpOnly/i)
    assert.match(accessCookie ?? '', /SameSite=Lax/i)
    assert.doesNotMatch(accessCookie ?? '', /Secure/i)
    assert.match(refreshCookie ?? '', /HttpOnly/i)
    assert.match(refreshCookie ?? '', /Path=\/api\/v1\/auth/i)
    assert.equal(jar.has('access_token'), true)
    assert.equal(jar.has('refresh_token'), true)
  })

  it('uses the same message for an unknown email, a wrong password, and an inactive account', async () => {
    const unknown = await login(baseUrl, cookieJar(), 'missing@example.com', employeePassword)
    const wrong = await login(baseUrl, cookieJar(), 'employee@example.com', 'wrong-password-12')
    const inactive = await login(baseUrl, cookieJar(), 'inactive@example.com', employeePassword)

    assert.equal(unknown.status, 401)
    assert.equal(wrong.status, 401)
    assert.equal(inactive.status, 401)
    assert.equal(unknown.body.message, 'Invalid email or password')
    assert.equal(wrong.body.message, unknown.body.message)
    assert.equal(inactive.body.message, unknown.body.message)
  })

  it('rejects mass assignment and missing CSRF tokens', async () => {
    const promoted = await login(baseUrl, cookieJar(), 'employee@example.com', employeePassword, {
      role: 'admin',
    })
    const jar = cookieJar()
    await prepareCsrf(baseUrl, jar)
    const missing = await send(baseUrl, jar, '/api/v1/auth/login', {
      method: 'POST',
      csrf: false,
      body: { email: 'employee@example.com', password: employeePassword },
    })
    const mismatched = await send(baseUrl, jar, '/api/v1/auth/login', {
      method: 'POST',
      csrfToken: 'different-csrf-token-value',
      body: { email: 'employee@example.com', password: employeePassword },
    })

    assert.equal(promoted.status, 400)
    assert.equal(missing.status, 403)
    assert.equal(mismatched.status, 403)
    assert.equal(missing.body.message, 'Request could not be verified')
  })

  it('requires a valid access token for the current employee', async () => {
    const missing = await send(baseUrl, cookieJar(), '/api/v1/auth/me')
    const invalidJar = cookieJar()
    invalidJar.set('access_token', 'not-a-token')
    const invalid = await send(baseUrl, invalidJar, '/api/v1/auth/me')
    const expiredJar = cookieJar()
    expiredJar.set(
      'access_token',
      jwt.sign({ role: 'employee', typ: 'access' }, env.JWT_ACCESS_SECRET ?? '', {
        subject: employeeId,
        expiresIn: -10,
      }),
    )
    const expired = await send(baseUrl, expiredJar, '/api/v1/auth/me')
    const jar = cookieJar()
    await login(baseUrl, jar, 'employee@example.com', employeePassword)
    const current = await send(baseUrl, jar, '/api/v1/auth/me')
    const stored = await User.findById(employeeId).select('+passwordHash')

    assert.equal(missing.status, 401)
    assert.equal(invalid.status, 401)
    assert.equal(expired.status, 401)
    assert.equal(current.status, 200)
    assert.equal(current.body.data?.id, employeeId)
    assert.equal(JSON.stringify(current.body).includes('passwordHash'), false)
    assert.equal(stored?.passwordHash === employeePassword, false)
    assert.equal(stored?.toJSON().passwordHash, undefined)
  })

  it('rotates refresh sessions and rejects expired or revoked ones', async () => {
    const jar = cookieJar()
    await login(baseUrl, jar, 'employee@example.com', employeePassword)
    const previousRefresh = jar.get('refresh_token')
    const refreshed = await send(baseUrl, jar, '/api/v1/auth/refresh', { method: 'POST' })
    const nextRefresh = jar.get('refresh_token')
    jar.set('refresh_token', previousRefresh ?? '')
    const replayed = await send(baseUrl, jar, '/api/v1/auth/refresh', { method: 'POST' })

    const expiredToken = createOpaqueToken()
    await Session.create({
      userId: employeeId,
      tokenHash: hashToken(expiredToken),
      expiresAt: new Date(Date.now() - 1000),
      revokedAt: null,
    })
    const expiredJar = cookieJar()
    await prepareCsrf(baseUrl, expiredJar)
    expiredJar.set('refresh_token', expiredToken)
    const expired = await send(baseUrl, expiredJar, '/api/v1/auth/refresh', { method: 'POST' })

    const revokedToken = createOpaqueToken()
    await Session.create({
      userId: employeeId,
      tokenHash: hashToken(revokedToken),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
    })
    const revokedJar = cookieJar()
    await prepareCsrf(baseUrl, revokedJar)
    revokedJar.set('refresh_token', revokedToken)
    const revoked = await send(baseUrl, revokedJar, '/api/v1/auth/refresh', { method: 'POST' })

    assert.equal(refreshed.status, 200)
    assert.equal(refreshed.body.data?.email, 'employee@example.com')
    assert.equal(typeof previousRefresh === 'string' && previousRefresh !== nextRefresh, true)
    assert.equal(
      JSON.stringify(refreshed.body).includes(nextRefresh ?? 'missing-refresh-token'),
      false,
    )
    assert.equal(replayed.status, 401)
    assert.equal(expired.status, 401)
    assert.equal(revoked.status, 401)
  })

  it('logs out, clears cookies, and invalidates the refresh session', async () => {
    const jar = cookieJar()
    await login(baseUrl, jar, 'admin@example.com', adminPassword)
    const refreshToken = jar.get('refresh_token')
    const loggedOut = await send(baseUrl, jar, '/api/v1/auth/logout', { method: 'POST' })
    const current = await send(baseUrl, jar, '/api/v1/auth/me')
    const cleared = loggedOut.cookies.join('\n')
    const replayJar = cookieJar()
    await prepareCsrf(baseUrl, replayJar)
    replayJar.set('refresh_token', refreshToken ?? '')
    const replayed = await send(baseUrl, replayJar, '/api/v1/auth/refresh', { method: 'POST' })

    assert.equal(loggedOut.status, 200)
    assert.match(cleared, /access_token=/i)
    assert.match(cleared, /HttpOnly/i)
    assert.equal(jar.has('access_token'), false)
    assert.equal(jar.has('refresh_token'), false)
    assert.equal(current.status, 401)
    assert.equal(replayed.status, 401)
  })

  it('keeps password reset tokens single-use, expiring, and out of the response', async () => {
    const unknown = await login(baseUrl, cookieJar(), 'nobody@example.com', employeePassword)
    const jar = cookieJar()
    await prepareCsrf(baseUrl, jar)
    const forgot = await send(baseUrl, jar, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: { email: 'missing@example.com' },
    })
    const issued = await issuePasswordReset('Reset@Example.com')
    const known = await send(baseUrl, jar, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: { email: 'reset@example.com' },
    })
    const serialized = JSON.stringify(known.body)

    assert.ok(issued)
    assert.equal(forgot.body.message, known.body.message)
    assert.equal(known.body.data?.delivery, 'pending')
    assert.equal(serialized.includes(issued.token), false)
    assert.equal(unknown.body.message, 'Invalid email or password')

    const resetJar = cookieJar()
    await prepareCsrf(baseUrl, resetJar)
    await login(baseUrl, resetJar, 'reset@example.com', employeePassword)
    const oldRefresh = resetJar.get('refresh_token')
    const reset = await send(baseUrl, resetJar, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: { token: issued.token, password: 'replacement-password-1' },
    })
    await prepareCsrf(baseUrl, resetJar)
    const reused = await send(baseUrl, resetJar, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: { token: issued.token, password: 'another-password-123' },
    })
    const replayJar = cookieJar()
    await prepareCsrf(baseUrl, replayJar)
    replayJar.set('refresh_token', oldRefresh ?? '')
    const revoked = await send(baseUrl, replayJar, '/api/v1/auth/refresh', { method: 'POST' })
    const relogin = await login(baseUrl, cookieJar(), 'reset@example.com', 'replacement-password-1')

    const expiredToken = createOpaqueToken()
    const resetUser = await User.findOne({ email: 'reset@example.com' })
    await PasswordReset.create({
      userId: resetUser?._id,
      tokenHash: hashToken(expiredToken),
      expiresAt: new Date(Date.now() - 1000),
      usedAt: null,
    })
    const expired = await send(baseUrl, resetJar, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: { token: expiredToken, password: 'replacement-password-2' },
    })

    assert.equal(reset.status, 200)
    assert.equal(JSON.stringify(reset.body).includes(issued.token), false)
    assert.equal(reused.status, 400)
    assert.equal(revoked.status, 401)
    assert.equal(relogin.status, 200)
    assert.equal(expired.status, 400)
  })

  it('enforces admin and employee permissions', async () => {
    const adminResult = await runMiddleware(requirePermission('users.manage'), {
      id: '1',
      name: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
    })
    const employeeResult = await runMiddleware(requirePermission('users.manage'), {
      id: '2',
      name: 'Employee',
      email: 'employee@example.com',
      role: 'employee',
    })
    const anonymousResult = await runMiddleware(requireRole('admin'))
    const employeeActor = {
      id: '2',
      name: 'Employee',
      email: 'employee@example.com',
      role: 'employee' as const,
    }
    const employeeRead = await runMiddleware(requirePermission('vendors.read'), employeeActor)
    const employeeWrite = await runMiddleware(requirePermission('vendors.write'), employeeActor)
    const employeeBank = await runMiddleware(requirePermission('vendors.bank.read'), employeeActor)
    const employeeUpload = await runMiddleware(requirePermission('documents.upload'), employeeActor)
    const employeeDocuments = await runMiddleware(requirePermission('documents.read'), employeeActor)

    assert.equal(adminResult.statusCode, 200)
    assert.equal(employeeResult.statusCode, 403)
    assert.equal(anonymousResult.statusCode, 401)
    assert.equal(employeeRead.statusCode, 200)
    assert.equal(employeeWrite.statusCode, 403)
    assert.equal(employeeBank.statusCode, 200)
    assert.equal(employeeUpload.statusCode, 403)
    assert.equal(employeeDocuments.statusCode, 200)
  })

  it('provisions one normalized administrator and rejects a duplicate', async () => {
    await assert.rejects(
      () =>
        provisionInitialAdmin(
          {
            name: 'Ada Admin',
            email: 'Ada.Admin@Example.com',
            password: 'initial-admin-password',
            role: 'employee',
            passwordHash: 'plaintext',
          },
          mongoose.connection.name,
        ),
      (error: unknown) => error instanceof Error && error.name === 'ZodError',
    )
    await provisionInitialAdmin(
      {
        name: 'Ada Admin',
        email: 'Ada.Admin@Example.com',
        password: 'initial-admin-password',
      },
      mongoose.connection.name,
    )
    const created = await User.findOne({ email: 'ada.admin@example.com' }).select('+passwordHash')

    assert.equal(created?.role, 'admin')
    assert.equal(created?.email, 'ada.admin@example.com')
    assert.equal(created?.passwordHash === 'initial-admin-password', false)
    assert.equal(created?.passwordHash?.startsWith('$argon2id$'), true)

    await assert.rejects(
      () =>
        provisionInitialAdmin(
          {
            name: 'Ada Admin',
            email: 'ada.admin@example.com',
            password: 'initial-admin-password',
          },
          mongoose.connection.name,
        ),
      /already exists/,
    )
  })
})

const runMiddleware = async (
  middleware: RequestHandler,
  authUser?: Express.Request['authUser'],
): Promise<{ statusCode: number }> =>
  new Promise((resolve) => {
    const result = { statusCode: 200 }
    const req = { authUser } as Parameters<RequestHandler>[0]
    const res = {
      status(code: number) {
        result.statusCode = code
        return this
      },
      json() {
        resolve(result)
        return this
      },
    }

    middleware(req, res as unknown as Parameters<RequestHandler>[1], (error?: unknown) => {
      if (error instanceof AppError) {
        result.statusCode = error.statusCode
      }

      resolve(result)
    })
  })
