import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { createApp } from '../src/app.js'
import { testDatabaseName } from '../src/config/mongo-uri.js'
import { hashPassword } from '../src/modules/auth/passwords.js'
import { Category } from '../src/modules/categories/category.model.js'
import { User } from '../src/modules/users/user.model.js'
import { Vendor } from '../src/modules/vendors/vendor.model.js'

const adminPassword = 'admin-password-123'
const employeePassword = 'employee-password-1'

type VendorBody = {
  id?: string
  companyName?: string
  contactPerson?: string | null
  mobileNumber?: string
  email?: string | null
  country?: string
  city?: string | null
  moq?: string | null
  status?: string
  categories?: Array<{ id: string; name: string }>
  createdBy?: { id: string; name: string } | null
  updatedBy?: { id: string; name: string } | null
  createdAt?: string
  passwordHash?: string
}

type ApiBody = {
  success?: boolean
  message?: string
  data?: VendorBody | VendorBody[] | Array<{ id: string; name: string; isActive: boolean }>
  warnings?: { duplicates: Array<{ id: string; companyName: string; matchedOn: string[] }> }
  pagination?: { page: number; limit: number; total: number; totalPages: number }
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
  options: { method?: string; body?: unknown; csrf?: boolean; csrfToken?: string } = {},
) => {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = { Accept: 'application/json' }
  const cookie = [...jar.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
  if (cookie) headers.Cookie = cookie
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.csrf !== false && method !== 'GET' && method !== 'HEAD') {
    const token = options.csrfToken ?? jar.get('csrf_token')
    if (token) headers['X-CSRF-Token'] = token
  }
  const response = await fetch(`${baseUrl}${requestPath}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
  storeCookies(jar, response)
  const text = await response.text()
  return { status: response.status, body: text ? (JSON.parse(text) as ApiBody) : {}, text }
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

const vendor = (body: ApiBody): VendorBody => body.data as VendorBody
const vendors = (body: ApiBody): VendorBody[] => body.data as VendorBody[]

describe('vendor management', { concurrency: false }, () => {
  let memory: MongoMemoryServer
  let baseUrl = ''
  let server: ReturnType<ReturnType<typeof createApp>['listen']>
  let apparelId = ''
  let bagsId = ''
  let inactiveCategoryId = ''
  let adminId = ''

  before(async () => {
    memory = await MongoMemoryServer.create({ instance: { dbName: testDatabaseName } })
    await mongoose.connect(memory.getUri(), {
      dbName: testDatabaseName,
      autoIndex: true,
      serverSelectionTimeoutMS: 10000,
    })
    if (mongoose.connection.name !== testDatabaseName) {
      throw new Error('Refusing to run vendor tests outside the isolated test database')
    }
    const [apparel, bags, archived, admin] = await Promise.all([
      Category.create({ name: 'Apparel', isActive: true }),
      Category.create({ name: 'Bags', isActive: true }),
      Category.create({ name: 'Archived Gifts', isActive: false }),
      User.create({
        name: 'Admin Example',
        email: 'admin@example.com',
        passwordHash: await hashPassword(adminPassword),
        role: 'admin',
        isActive: true,
      }),
      User.create({
        name: 'Employee Example',
        email: 'employee@example.com',
        passwordHash: await hashPassword(employeePassword),
        role: 'employee',
        isActive: true,
      }),
    ])
    await User.create({
      name: 'Second Employee',
      email: 'second@example.com',
      passwordHash: await hashPassword(employeePassword),
      role: 'employee',
      isActive: true,
    })
    apparelId = apparel._id.toString()
    bagsId = bags._id.toString()
    inactiveCategoryId = archived._id.toString()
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

  it('creates shared vendors and rejects invalid vendor input', async () => {
    const anonymous = await send(baseUrl, cookieJar(), '/api/v1/vendors')
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    const missing = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: { mobileNumber: '+919876543210', country: 'India', categoryIds: [apparelId] },
    })
    const createdByAdmin = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Admin Supplies',
        mobileNumber: '+1 (415) 555-0134',
        country: 'United States',
        categoryIds: [apparelId],
        moq: 'about 2 dozen',
      },
    })
    const createdByEmployee = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Employee Supplies',
        contactPerson: 'Rita Cole',
        mobileNumber: '+44 20 7946 0958',
        email: 'Sales@Example.com',
        country: 'United Kingdom',
        state: 'England',
        city: 'London',
        address: '1 Example Street',
        categoryIds: [apparelId, bagsId, apparelId],
        moq: '50 pieces',
      },
    })
    const employeeCreate = await send(baseUrl, employee.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Employee Supplies',
        categoryIds: [apparelId],
      },
    })
    const invalidCategory = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Bad Category',
        mobileNumber: '+919876543210',
        country: 'India',
        categoryIds: ['not-an-id'],
      },
    })
    const missingCategory = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Missing Category',
        mobileNumber: '+919876543210',
        country: 'India',
        categoryIds: ['507f1f77bcf86cd799439011'],
      },
    })
    const inactiveCategory = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Inactive Category',
        mobileNumber: '+919876543210',
        country: 'India',
        categoryIds: [inactiveCategoryId],
      },
    })
    const protectedFields = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Protected Fields',
        mobileNumber: '+919876543210',
        country: 'India',
        categoryIds: [apparelId],
        status: 'inactive',
        createdBy: adminId,
        notes: 'do not store',
      },
    })
    const employeeRecord = vendor(createdByEmployee.body)
    const serialized = JSON.stringify(createdByEmployee.body)

    assert.equal(anonymous.status, 401)
    assert.equal(missing.status, 400)
    assert.equal(createdByAdmin.status, 201)
    assert.equal(vendor(createdByAdmin.body).status, 'active')
    assert.equal(vendor(createdByAdmin.body).moq, 'about 2 dozen')
    assert.equal(vendor(createdByAdmin.body).contactPerson, null)
    assert.equal(vendor(createdByAdmin.body).createdBy?.id, adminId)
    assert.equal(createdByEmployee.status, 201)
    assert.equal(employeeCreate.status, 403)
    assert.equal(employeeRecord.email, 'sales@example.com')
    assert.equal(employeeRecord.mobileNumber, '+44 20 7946 0958')
    assert.deepEqual(
      employeeRecord.categories?.map((category) => category.name),
      ['Apparel', 'Bags'],
    )
    assert.equal(employeeRecord.createdBy?.id, adminId)
    assert.equal(employeeRecord.createdBy?.name, 'Admin Example')
    assert.equal(invalidCategory.status, 400)
    assert.equal(missingCategory.status, 400)
    assert.equal(inactiveCategory.status, 400)
    assert.equal(protectedFields.status, 400)
    assert.equal(serialized.includes('passwordHash'), false)
    assert.equal(serialized.includes('$argon2'), false)
    assert.equal(serialized.includes('whatsappNumber'), false)
  })

  it('lists the same vendors for every employee', async () => {
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    const second = await login(baseUrl, 'second@example.com', employeePassword)
    const listed = await send(baseUrl, second.jar, '/api/v1/vendors?limit=100')
    const paged = await send(baseUrl, admin.jar, '/api/v1/vendors?page=1&limit=1&sortBy=companyName&sortOrder=asc')
    const filtered = await send(baseUrl, employee.jar, '/api/v1/vendors?status=active&sortBy=role')
    const names = vendors(listed.body).map((entry) => entry.companyName)
    const serialized = JSON.stringify(listed.body)

    assert.equal(listed.status, 200)
    assert.equal(names.includes('Admin Supplies'), true)
    assert.equal(names.includes('Employee Supplies'), true)
    assert.equal(paged.status, 200)
    assert.equal(paged.body.pagination?.limit, 1)
    assert.equal(paged.body.pagination?.page, 1)
    assert.equal((paged.body.pagination?.total ?? 0) >= 2, true)
    assert.equal(paged.body.pagination?.totalPages, paged.body.pagination?.total)
    assert.equal(vendors(paged.body)[0]?.companyName, 'Admin Supplies')
    assert.equal(filtered.status, 400)
    assert.equal(serialized.includes('passwordHash'), false)
    assert.equal(vendors(listed.body)[0]?.createdBy?.name !== undefined, true)
  })

  it('defaults to contact person first and keeps recently added as an explicit sort', async () => {
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    const withContact = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Contact Sort Named',
        contactPerson: 'Priya Shah',
        country: 'Sortland',
        categoryIds: [apparelId],
      },
    })
    const withoutContact = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Contact Sort Blank',
        country: 'Sortland',
        categoryIds: [apparelId],
      },
    })
    const whitespace = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Contact Sort Spaces',
        contactPerson: '   ',
        country: 'Sortland',
        categoryIds: [apparelId],
      },
    })
    const olderNamed = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Contact Sort Older Named',
        contactPerson: 'Older Contact',
        country: 'Sortland',
        categoryIds: [apparelId],
      },
    })
    await Vendor.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(vendor(olderNamed.body).id) },
      { $set: { createdAt: new Date('2020-01-01T00:00:00.000Z') } },
    )

    const defaultSort = await send(baseUrl, employee.jar, '/api/v1/vendors?country=Sortland&limit=100')
    const explicit = await send(
      baseUrl,
      employee.jar,
      '/api/v1/vendors?country=Sortland&sortBy=contactPersonFirst&sortOrder=desc&limit=100',
    )
    const recent = await send(
      baseUrl,
      employee.jar,
      '/api/v1/vendors?country=Sortland&sortBy=createdAt&sortOrder=desc&limit=100',
    )
    const names = (response: { body: { data?: unknown } }) =>
      vendors(response.body as never).map((entry) => entry.companyName)
    const defaultNames = names(defaultSort)
    const namedIndex = defaultNames.indexOf('Contact Sort Named')
    const olderNamedIndex = defaultNames.indexOf('Contact Sort Older Named')
    const blankIndex = defaultNames.indexOf('Contact Sort Blank')
    const spacesIndex = defaultNames.indexOf('Contact Sort Spaces')

    assert.equal(withContact.status, 201)
    assert.equal(withoutContact.status, 201)
    assert.equal(whitespace.status, 201)
    assert.equal(vendor(whitespace.body).contactPerson, null)
    assert.equal(defaultSort.status, 200)
    assert.equal(explicit.status, 200)
    assert.equal(recent.status, 200)
    assert.equal(defaultSort.body.pagination?.total, 4)
    assert.deepEqual(defaultNames, names(explicit))
    assert.equal(namedIndex < blankIndex, true)
    assert.equal(namedIndex < spacesIndex, true)
    assert.equal(olderNamedIndex < blankIndex, true)
    assert.equal(namedIndex < olderNamedIndex, true)
    assert.equal(names(recent)[0], 'Contact Sort Spaces')
  })

  it('returns vendor details across employees and rejects unknown ids', async () => {
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    const listed = await send(baseUrl, employee.jar, '/api/v1/vendors?limit=100')
    const shared = vendors(listed.body).find((entry) => entry.companyName === 'Admin Supplies')
    const details = await send(baseUrl, employee.jar, `/api/v1/vendors/${shared?.id}`)
    const malformed = await send(baseUrl, employee.jar, '/api/v1/vendors/not-an-id')
    const missing = await send(baseUrl, employee.jar, '/api/v1/vendors/507f1f77bcf86cd799439011')

    assert.equal(details.status, 200)
    assert.equal(vendor(details.body).companyName, 'Admin Supplies')
    assert.equal(vendor(details.body).createdBy?.id, adminId)
    assert.equal(malformed.status, 400)
    assert.equal(missing.status, 404)
  })

  it('lets an administrator update a shared vendor and rejects employee edits', async () => {
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    const listed = await send(baseUrl, employee.jar, '/api/v1/vendors?limit=100')
    const original = vendors(listed.body).find((entry) => entry.companyName === 'Admin Supplies')
    const employeeUpdate = await send(baseUrl, employee.jar, `/api/v1/vendors/${original?.id}`, {
      method: 'PATCH',
      body: { city: 'Austin', contactPerson: 'Alex Kim' },
    })
    const updated = await send(baseUrl, admin.jar, `/api/v1/vendors/${original?.id}`, {
      method: 'PATCH',
      body: { city: 'Austin', contactPerson: 'Alex Kim' },
    })
    const cleared = await send(baseUrl, admin.jar, `/api/v1/vendors/${original?.id}`, {
      method: 'PATCH',
      body: { contactPerson: null },
    })
    const empty = await send(baseUrl, admin.jar, `/api/v1/vendors/${original?.id}`, {
      method: 'PATCH',
      body: {},
    })
    const statusOnEdit = await send(baseUrl, admin.jar, `/api/v1/vendors/${original?.id}`, {
      method: 'PATCH',
      body: { status: 'inactive' },
    })
    const record = vendor(cleared.body)

    assert.equal(employeeUpdate.status, 403)
    assert.equal(updated.status, 200)
    assert.equal(vendor(updated.body).city, 'Austin')
    assert.equal(vendor(updated.body).companyName, 'Admin Supplies')
    assert.equal(vendor(updated.body).createdBy?.id, adminId)
    assert.equal(vendor(updated.body).updatedBy?.id, adminId)
    assert.equal(cleared.status, 200)
    assert.equal(record.contactPerson, null)
    assert.equal(record.city, 'Austin')
    assert.equal(record.createdBy?.id, adminId)
    assert.equal(record.updatedBy?.id, adminId)
    assert.equal(record.status, 'active')
    assert.equal(empty.status, 400)
    assert.equal(statusOnEdit.status, 400)
  })

  it('restricts vendor status changes to administrators', async () => {
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    const listed = await send(baseUrl, admin.jar, '/api/v1/vendors?limit=100')
    const original = vendors(listed.body).find((entry) => entry.companyName === 'Employee Supplies')
    const forbidden = await send(baseUrl, employee.jar, `/api/v1/vendors/${original?.id}/status`, {
      method: 'PATCH',
      body: { status: 'inactive' },
    })
    const deactivated = await send(baseUrl, admin.jar, `/api/v1/vendors/${original?.id}/status`, {
      method: 'PATCH',
      body: { status: 'inactive' },
    })
    const repeated = await send(baseUrl, admin.jar, `/api/v1/vendors/${original?.id}/status`, {
      method: 'PATCH',
      body: { status: 'inactive' },
    })
    const inactiveList = await send(baseUrl, employee.jar, '/api/v1/vendors?status=inactive&limit=100')
    const reactivated = await send(baseUrl, admin.jar, `/api/v1/vendors/${original?.id}/status`, {
      method: 'PATCH',
      body: { status: 'active' },
    })

    assert.equal(forbidden.status, 403)
    assert.equal(deactivated.status, 200)
    assert.equal(vendor(deactivated.body).status, 'inactive')
    assert.equal(vendor(deactivated.body).companyName, 'Employee Supplies')
    assert.equal(vendor(deactivated.body).email, 'sales@example.com')
    assert.equal(repeated.status, 200)
    assert.equal(vendors(inactiveList.body).some((entry) => entry.id === original?.id), true)
    assert.equal(reactivated.status, 200)
    assert.equal(vendor(reactivated.body).status, 'active')
    assert.equal(vendor(reactivated.body).createdBy?.id, adminId)
  })

  it('warns about possible duplicates without blocking them', async () => {
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const first = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Duplicate Goods',
        mobileNumber: '+919800000001',
        email: 'dup@example.com',
        country: 'India',
        categoryIds: [apparelId],
      },
    })
    const sameName = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'duplicate   goods',
        mobileNumber: '+919800000002',
        email: 'other@example.com',
        country: 'India',
        categoryIds: [bagsId],
      },
    })
    const sameMobile = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Mobile Match',
        mobileNumber: '+91 98000 00001',
        country: 'India',
        categoryIds: [apparelId],
      },
    })
    const sameEmail = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Email Match',
        mobileNumber: '+919800000003',
        email: 'DUP@example.com',
        country: 'India',
        categoryIds: [apparelId],
      },
    })
    const self = await send(baseUrl, admin.jar, `/api/v1/vendors/${vendor(sameEmail.body).id}`, {
      method: 'PATCH',
      body: { city: 'Hyderabad' },
    })
    const nameWarning = sameName.body.warnings?.duplicates.find(
      (match) => match.id === vendor(first.body).id,
    )

    assert.equal(first.status, 201)
    assert.equal(sameName.status, 201)
    assert.equal(sameMobile.status, 201)
    assert.equal(sameEmail.status, 201)
    assert.deepEqual(nameWarning?.matchedOn, ['companyName'])
    assert.equal(
      sameMobile.body.warnings?.duplicates.some(
        (match) => match.id === vendor(first.body).id && match.matchedOn.includes('mobileNumber'),
      ),
      true,
    )
    assert.equal(
      sameEmail.body.warnings?.duplicates.some(
        (match) => match.id === vendor(first.body).id && match.matchedOn.includes('email'),
      ),
      true,
    )
    assert.equal(
      self.body.warnings?.duplicates.some((match) => match.id === vendor(sameEmail.body).id),
      false,
    )
  })

  it('rejects inactive employees and invalid CSRF tokens', async () => {
    const employee = await login(baseUrl, 'second@example.com', employeePassword)
    await User.updateOne({ email: 'second@example.com' }, { isActive: false })
    const inactive = await send(baseUrl, employee.jar, '/api/v1/vendors')
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const missingCsrf = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      csrf: false,
      body: {
        companyName: 'No CSRF',
        mobileNumber: '+919800000009',
        country: 'India',
        categoryIds: [apparelId],
      },
    })
    const invalidCsrf = await send(baseUrl, admin.jar, '/api/v1/vendors', {
      method: 'POST',
      csrfToken: 'not-the-cookie',
      body: {
        companyName: 'Bad CSRF',
        mobileNumber: '+919800000009',
        country: 'India',
        categoryIds: [apparelId],
      },
    })

    assert.equal(inactive.status, 401)
    assert.equal(missingCsrf.status, 403)
    assert.equal(invalidCsrf.status, 403)
  })

  it('returns active categories to authorized employees', async () => {
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    const categories = await send(baseUrl, employee.jar, '/api/v1/categories')
    const anonymous = await send(baseUrl, cookieJar(), '/api/v1/categories')
    const names = (categories.body.data as Array<{ name: string; isActive: boolean }>).map(
      (category) => category.name,
    )

    assert.equal(categories.status, 200)
    assert.deepEqual(names, ['Apparel', 'Bags'])
    assert.equal(
      (categories.body.data as Array<{ isActive: boolean }>).every((category) => category.isActive),
      true,
    )
    assert.equal(anonymous.status, 401)
  })
})
