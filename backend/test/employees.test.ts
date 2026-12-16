import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { createApp } from '../src/app.js'
import { testDatabaseName } from '../src/config/mongo-uri.js'
import { captureOutboundMail, failNextOutboundMail, sentMail } from '../src/modules/email/mailer.js'
import { hashPassword } from '../src/modules/auth/passwords.js'
import { createOpaqueToken, hashToken } from '../src/modules/auth/tokens.js'
import { Invitation } from '../src/modules/users/invitation.model.js'
import { User } from '../src/modules/users/user.model.js'

captureOutboundMail()

const adminPassword = 'admin-password-123'
const employeePassword = 'employee-password-1'

type ApiBody = {
  success?: boolean
  message?: string
  data?: {
    id?: string
    email?: string
    role?: string
    status?: string
    delivery?: string | null
    items?: Array<{ id: string; email: string; status: string; kind: string }>
    passwordHash?: string
    token?: string
  }
}

const cookieJar = () => new Map<string, string>()

const storeCookies = (jar: Map<string, string>, response: Response): void => {
  for (const cookie of response.headers.getSetCookie()) {
    const [pair, ...attributes] = cookie.split(';').map((part) => part.trim())
    const separator = pair?.indexOf('=') ?? -1
    if (!pair || separator <= 0) continue
    const name = pair.slice(0, separator)
    const value = pair.slice(separator + 1)
    const expired = attributes.some(
      (attribute) =>
        attribute.toLowerCase().startsWith('max-age=0') ||
        (attribute.toLowerCase().startsWith('expires=') && attribute.includes('1970')),
    )
    if (expired || value.length === 0) jar.delete(name)
    else jar.set(name, value)
  }
}

const send = async (
  baseUrl: string,
  jar: Map<string, string>,
  requestPath: string,
  options: { method?: string; body?: unknown; csrf?: boolean } = {},
) => {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = { Accept: 'application/json' }
  const cookie = [...jar.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
  if (cookie) headers.Cookie = cookie
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.csrf !== false && method !== 'GET' && method !== 'HEAD') {
    const token = jar.get('csrf_token')
    if (token) headers['X-CSRF-Token'] = token
  }
  const response = await fetch(`${baseUrl}${requestPath}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
  storeCookies(jar, response)
  const text = await response.text()
  return { status: response.status, body: text ? (JSON.parse(text) as ApiBody) : {} }
}

const prepare = async (baseUrl: string, jar: Map<string, string>) => {
  const response = await send(baseUrl, jar, '/api/v1/auth/csrf')
  assert.equal(response.status, 200)
}

const login = async (baseUrl: string, email: string, password: string) => {
  const jar = cookieJar()
  await prepare(baseUrl, jar)
  const response = await send(baseUrl, jar, '/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
  })
  return { jar, response }
}

const tokenFromMail = (): string => {
  const message = sentMail().at(-1)
  const link = message?.text.match(/https?:\/\/\S+/)?.[0]
  assert.ok(link)
  return new URL(link).searchParams.get('token') ?? ''
}

describe('employee management', { concurrency: false }, () => {
  let memory: MongoMemoryServer
  let baseUrl = ''
  let server: ReturnType<ReturnType<typeof createApp>['listen']>
  let adminId = ''

  before(async () => {
    captureOutboundMail()
    memory = await MongoMemoryServer.create({ instance: { dbName: testDatabaseName } })
    await mongoose.connect(memory.getUri(), {
      dbName: testDatabaseName,
      autoIndex: true,
      serverSelectionTimeoutMS: 10000,
    })
    if (mongoose.connection.name !== testDatabaseName) {
      throw new Error('Refusing to run employee tests outside the isolated test database')
    }
    const admin = await User.create({
      name: 'Admin Example',
      email: 'admin@example.com',
      passwordHash: await hashPassword(adminPassword),
      role: 'admin',
      isActive: true,
    })
    adminId = admin._id.toString()
    const app = createApp()
    server = app.listen(0)
    await once(server, 'listening')
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  after(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
    await mongoose.disconnect()
    if (memory) await memory.stop()
  })

  it('lets an administrator invite an employee and keeps the token out of the response', async () => {
    const { jar, response: signedIn } = await login(baseUrl, 'admin@example.com', adminPassword)
    assert.equal(signedIn.status, 200)
    const invited = await send(baseUrl, jar, '/api/v1/users/invite', {
      method: 'POST',
      body: { name: 'Pat <Employee>', email: 'Pat@Example.com', role: 'employee' },
    })
    const token = tokenFromMail()
    const serialized = JSON.stringify(invited.body)
    const message = sentMail().at(-1)

    assert.equal(invited.status, 201)
    assert.equal(invited.body.data?.email, 'pat@example.com')
    assert.equal(invited.body.data?.delivery, 'sent')
    assert.equal(serialized.includes(token), false)
    assert.equal(message?.subject, "You're invited to join ShelfMerch Vendor Directory")
    assert.equal(message?.html.includes('Pat &lt;Employee&gt;'), true)
    assert.equal(message?.html.includes(token), true)

    const employeeSession = await login(baseUrl, 'pat@example.com', employeePassword)
    assert.equal(employeeSession.response.status, 401)
  })

  it('rejects duplicate invitations and existing accounts', async () => {
    const { jar } = await login(baseUrl, 'admin@example.com', adminPassword)
    const duplicate = await send(baseUrl, jar, '/api/v1/users/invite', {
      method: 'POST',
      body: { name: 'Pat Again', email: 'pat@example.com', role: 'employee' },
    })
    const existing = await send(baseUrl, jar, '/api/v1/users/invite', {
      method: 'POST',
      body: { name: 'Admin Copy', email: 'admin@example.com', role: 'employee' },
    })
    assert.equal(duplicate.status, 409)
    assert.equal(existing.status, 409)
  })

  it('reports email failure and lets a resend replace the previous token', async () => {
    const { jar } = await login(baseUrl, 'admin@example.com', adminPassword)
    const created = await send(baseUrl, jar, '/api/v1/users/invite', {
      method: 'POST',
      body: { name: 'Retry Person', email: 'retry@example.com', role: 'employee' },
    })
    const previous = tokenFromMail()
    failNextOutboundMail()
    const failed = await send(baseUrl, jar, `/api/v1/users/invitations/${created.body.data?.id}/resend`, {
      method: 'POST',
    })
    const resent = await send(baseUrl, jar, `/api/v1/users/invitations/${created.body.data?.id}/resend`, {
      method: 'POST',
    })
    const next = tokenFromMail()
    const oldCheck = await send(
      baseUrl,
      cookieJar(),
      `/api/v1/auth/invitations/validate?token=${encodeURIComponent(previous)}`,
    )
    const newCheck = await send(
      baseUrl,
      cookieJar(),
      `/api/v1/auth/invitations/validate?token=${encodeURIComponent(next)}`,
    )

    assert.equal(created.status, 201)
    assert.equal(failed.status, 502)
    assert.equal(failed.body.data?.delivery, 'failed')
    assert.equal(resent.status, 200)
    assert.equal(previous === next, false)
    assert.equal(oldCheck.status, 400)
    assert.equal(newCheck.status, 200)
    assert.equal(JSON.stringify(resent.body).includes(next), false)
  })

  it('expires, revokes, and accepts an invitation once', async () => {
    const expiredToken = createOpaqueToken()
    await Invitation.create({
      name: 'Old Invite',
      email: 'expired@example.com',
      role: 'employee',
      tokenHash: hashToken(expiredToken),
      invitedBy: adminId,
      expiresAt: new Date(Date.now() - 1000),
      acceptedAt: null,
      revokedAt: null,
      claimedAt: null,
    })
    const expiredCheck = await send(
      baseUrl,
      cookieJar(),
      `/api/v1/auth/invitations/validate?token=${encodeURIComponent(expiredToken)}`,
    )
    assert.equal(expiredCheck.status, 400)
    assert.match(expiredCheck.body.message ?? '', /expired/i)

    const { jar } = await login(baseUrl, 'admin@example.com', adminPassword)
    const invited = await send(baseUrl, jar, '/api/v1/users/invite', {
      method: 'POST',
      body: { name: 'New Hire', email: 'hire@example.com', role: 'employee' },
    })
    const token = tokenFromMail()
    const revoked = await send(baseUrl, jar, `/api/v1/users/invitations/${invited.body.data?.id}/revoke`, {
      method: 'POST',
    })
    await prepare(baseUrl, cookieJar())
    const acceptRevoked = await send(baseUrl, cookieJar(), '/api/v1/auth/invitations/accept', {
      method: 'POST',
      csrf: false,
    })
    const jar2 = cookieJar()
    await prepare(baseUrl, jar2)
    const rejected = await send(baseUrl, jar2, '/api/v1/auth/invitations/accept', {
      method: 'POST',
      body: { token, password: 'new-hire-password', confirmPassword: 'new-hire-password' },
    })
    assert.equal(revoked.status, 200)
    assert.equal(acceptRevoked.status, 403)
    assert.equal(rejected.status, 400)

    const minInvite = await send(baseUrl, jar, '/api/v1/users/invite', {
      method: 'POST',
      body: { name: 'Min Pass', email: 'minpass@example.com', role: 'employee' },
    })
    const minToken = tokenFromMail()
    const tooShortJar = cookieJar()
    await prepare(baseUrl, tooShortJar)
    const tooShort = await send(baseUrl, tooShortJar, '/api/v1/auth/invitations/accept', {
      method: 'POST',
      body: { token: minToken, password: '12345', confirmPassword: '12345' },
    })
    const minLengthJar = cookieJar()
    await prepare(baseUrl, minLengthJar)
    const minLengthPassword = await send(baseUrl, minLengthJar, '/api/v1/auth/invitations/accept', {
      method: 'POST',
      body: { token: minToken, password: 'ab12!@', confirmPassword: 'ab12!@' },
    })
    assert.equal(minInvite.status, 201)
    assert.equal(tooShort.status, 400)
    assert.equal(minLengthPassword.status, 200)
    assert.equal(minLengthJar.has('access_token'), false)
    const minCreated = await User.findOne({ email: 'minpass@example.com' }).select('+passwordHash')
    assert.equal(minCreated?.passwordHash?.startsWith('$argon2id$'), true)
    const minLogin = await login(baseUrl, 'minpass@example.com', 'ab12!@')
    assert.equal(minLogin.response.status, 200)

    const replacement = await send(baseUrl, jar, '/api/v1/users/invite', {
      method: 'POST',
      body: { name: 'New Hire', email: 'hire@example.com', role: 'employee' },
    })
    const fresh = tokenFromMail()
    const weak = cookieJar()
    await prepare(baseUrl, weak)
    const weakPassword = await send(baseUrl, weak, '/api/v1/auth/invitations/accept', {
      method: 'POST',
      body: { token: fresh, password: 'short', confirmPassword: 'short' },
    })
    const firstJar = cookieJar()
    const secondJar = cookieJar()
    await prepare(baseUrl, firstJar)
    await prepare(baseUrl, secondJar)
    const [first, second] = await Promise.all([
      send(baseUrl, firstJar, '/api/v1/auth/invitations/accept', {
        method: 'POST',
        body: { token: fresh, password: 'new-hire-password', confirmPassword: 'new-hire-password' },
      }),
      send(baseUrl, secondJar, '/api/v1/auth/invitations/accept', {
        method: 'POST',
        body: { token: fresh, password: 'new-hire-password', confirmPassword: 'new-hire-password' },
      }),
    ])
    const statuses = [first.status, second.status].sort()
    const accepted = first.status === 200 ? first : second
    const created = await User.findOne({ email: 'hire@example.com' }).select('+passwordHash')
    const signedIn = await login(baseUrl, 'hire@example.com', 'new-hire-password')
    const employeeDirectory = await send(baseUrl, signedIn.jar, '/api/v1/users')

    assert.equal(replacement.status, 201)
    assert.equal(weakPassword.status, 400)
    assert.deepEqual(statuses, [200, 400])
    assert.equal(created?.passwordHash === 'new-hire-password', false)
    assert.equal(created?.passwordHash?.startsWith('$argon2id$'), true)
    assert.equal(JSON.stringify(first.body).includes('passwordHash'), false)
    assert.equal(accepted.body.message, 'Your account is ready. Sign in with your email and password.')
    assert.equal(firstJar.has('access_token'), false)
    assert.equal(firstJar.has('refresh_token'), false)
    assert.equal(secondJar.has('access_token'), false)
    assert.equal(secondJar.has('refresh_token'), false)
    assert.equal(signedIn.response.status, 200)
    assert.equal(signedIn.response.body.data?.role, 'employee')
    assert.equal(employeeDirectory.status, 403)
  })

  it('blocks employees from administration and protects the last administrator', async () => {
    const employee = await login(baseUrl, 'hire@example.com', 'new-hire-password')
    const forbidden = await send(baseUrl, employee.jar, '/api/v1/users')
    const { jar } = await login(baseUrl, 'admin@example.com', adminPassword)
    const demotion = await send(baseUrl, jar, `/api/v1/users/${adminId}`, {
      method: 'PATCH',
      body: { role: 'employee' },
    })
    const deactivation = await send(baseUrl, jar, `/api/v1/users/${adminId}/status`, {
      method: 'PATCH',
      body: { isActive: false },
    })
    const hired = await User.findOne({ email: 'hire@example.com' })
    const removed = await send(baseUrl, jar, `/api/v1/users/${hired?._id.toString()}/status`, {
      method: 'PATCH',
      body: { isActive: false },
    })
    const refresh = await send(baseUrl, employee.jar, '/api/v1/auth/refresh', { method: 'POST' })
    const loginAgain = await login(baseUrl, 'hire@example.com', 'new-hire-password')

    assert.equal(forbidden.status, 403)
    assert.equal(demotion.status, 403)
    assert.equal(deactivation.status, 403)
    assert.equal(removed.status, 200)
    assert.equal(removed.body.data?.status, 'inactive')
    assert.equal(refresh.status, 401)
    assert.equal(loginAgain.response.status, 401)
  })

  it('sends a password reset email without exposing the token', async () => {
    const jar = cookieJar()
    await prepare(baseUrl, jar)
    const logged: string[] = []
    const originalError = console.error
    console.error = (...args: unknown[]) => {
      logged.push(args.map((value) => String(value)).join(' '))
    }
    let failed: Awaited<ReturnType<typeof send>>
    let failedUnknown: Awaited<ReturnType<typeof send>>
    try {
      failNextOutboundMail()
      failed = await send(baseUrl, jar, '/api/v1/auth/forgot-password', {
        method: 'POST',
        body: { email: 'admin@example.com' },
      })
      failedUnknown = await send(baseUrl, jar, '/api/v1/auth/forgot-password', {
        method: 'POST',
        body: { email: 'missing@example.com' },
      })
    } finally {
      console.error = originalError
    }
    const requested = await send(baseUrl, jar, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: { email: 'admin@example.com' },
    })
    const token = tokenFromMail()
    const unknown = await send(baseUrl, jar, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: { email: 'missing@example.com' },
    })
    const resetJar = cookieJar()
    await prepare(baseUrl, resetJar)
    const reset = await send(baseUrl, resetJar, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: { token, password: 'replacement-admin-pw' },
    })
    const signedIn = await login(baseUrl, 'admin@example.com', 'replacement-admin-pw')

    assert.equal(failed.status, 200)
    assert.deepEqual(failed.body, failedUnknown.body)
    assert.equal(logged.includes('Password reset email could not be sent.'), true)
    assert.equal(logged.some((line) => /admin@example.com|token=/i.test(line)), false)
    assert.equal(requested.status, 200)
    assert.equal(requested.body.data?.delivery, 'sent')
    assert.equal(JSON.stringify(requested.body).includes(token), false)
    assert.equal(unknown.status, 200)
    assert.equal(unknown.body.message, requested.body.message)
    assert.equal(unknown.body.data?.delivery, requested.body.data?.delivery)
    assert.match(sentMail().at(-1)?.text ?? '', /reset-password\?token=/)
    assert.equal(reset.status, 200)
    assert.equal(signedIn.response.status, 200)
  })
})
