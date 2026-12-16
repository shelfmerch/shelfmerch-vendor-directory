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
import { listVendorsSchema } from '../src/modules/vendors/vendor.validation.js'

const adminPassword = 'admin-password-123'
const employeePassword = 'employee-password-1'

type CategoryBody = {
  id?: string
  name?: string
  isActive?: boolean
  vendorCount?: number
  createdAt?: string
}

type VendorBody = {
  id?: string
  companyName?: string
  categories?: Array<{ id: string; name: string }>
  country?: string
  city?: string | null
}

type ApiBody = {
  success?: boolean
  data?:
    | CategoryBody
    | CategoryBody[]
    | VendorBody
    | VendorBody[]
    | {
        countries: string[]
        states: string[]
        cities: string[]
        categories: Array<{ id: string; name: string }>
      }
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
  return { status: response.status, body: text ? (JSON.parse(text) as ApiBody) : {}, text }
}

const prepare = async (baseUrl: string, jar: Map<string, string>) => {
  assert.equal((await send(baseUrl, jar, '/api/v1/auth/csrf')).status, 200)
}

const login = async (baseUrl: string, email: string, password: string) => {
  const jar = cookieJar()
  await prepare(baseUrl, jar)
  const response = await send(baseUrl, jar, '/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
  })
  assert.equal(response.status, 200)
  return jar
}

const categories = (body: ApiBody): CategoryBody[] => body.data as CategoryBody[]
const category = (body: ApiBody): CategoryBody => body.data as CategoryBody
const vendors = (body: ApiBody): VendorBody[] => body.data as VendorBody[]
const vendor = (body: ApiBody): VendorBody => body.data as VendorBody

describe('category management and vendor search', { concurrency: false }, () => {
  let memory: MongoMemoryServer
  let baseUrl = ''
  let server: ReturnType<ReturnType<typeof createApp>['listen']>
  let apparelId = ''
  let bagsId = ''

  before(async () => {
    memory = await MongoMemoryServer.create({ instance: { dbName: testDatabaseName } })
    await mongoose.connect(memory.getUri(), {
      dbName: testDatabaseName,
      autoIndex: true,
      serverSelectionTimeoutMS: 10000,
    })
    if (mongoose.connection.name !== testDatabaseName) {
      throw new Error('Refusing to run catalog tests outside the isolated test database')
    }
    const [apparel, bags] = await Promise.all([
      Category.create({ name: 'Apparel', isActive: true }),
      Category.create({ name: 'Bags', isActive: true }),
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
      User.create({
        name: 'Second Employee',
        email: 'second@example.com',
        passwordHash: await hashPassword(employeePassword),
        role: 'employee',
        isActive: true,
      }),
    ])
    apparelId = apparel._id.toString()
    bagsId = bags._id.toString()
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

  const vendorInput = (overrides: Record<string, unknown> = {}) => ({
    companyName: 'Shared Supplies',
    mobileNumber: '+919800000111',
    country: 'India',
    categoryIds: [apparelId],
    ...overrides,
  })

  it('lets only an administrator manage categories', async () => {
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    const created = await send(baseUrl, admin, '/api/v1/categories', {
      method: 'POST',
      body: { name: '  Kitchenware  ' },
    })
    const duplicate = await send(baseUrl, admin, '/api/v1/categories', {
      method: 'POST',
      body: { name: 'kitchenware' },
    })
    const invalid = await send(baseUrl, admin, '/api/v1/categories', {
      method: 'POST',
      body: { name: '!!!' },
    })
    const empty = await send(baseUrl, admin, '/api/v1/categories', {
      method: 'POST',
      body: { name: '   ' },
    })
    const extra = await send(baseUrl, admin, '/api/v1/categories', {
      method: 'POST',
      body: { name: 'Outdoor', isActive: false },
    })
    const forbidden = await send(baseUrl, employee, '/api/v1/categories', {
      method: 'POST',
      body: { name: 'Employee Category' },
    })
    const missingCsrf = await send(baseUrl, admin, '/api/v1/categories', {
      method: 'POST',
      csrf: false,
      body: { name: 'No Token' },
    })
    const anonymous = await send(baseUrl, cookieJar(), '/api/v1/categories')

    assert.equal(created.status, 201)
    assert.equal(category(created.body).name, 'Kitchenware')
    assert.equal(category(created.body).isActive, true)
    assert.equal(category(created.body).vendorCount, 0)
    assert.equal(duplicate.status, 409)
    assert.equal(invalid.status, 400)
    assert.equal(empty.status, 400)
    assert.equal(extra.status, 400)
    assert.equal(forbidden.status, 403)
    assert.equal(missingCsrf.status, 403)
    assert.equal(anonymous.status, 401)
  })

  it('renames a category in place and keeps vendor associations', async () => {
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    const created = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: vendorInput({ companyName: 'Rename Supplies', categoryIds: [apparelId] }),
    })
    const renamed = await send(baseUrl, admin, `/api/v1/categories/${apparelId}`, {
      method: 'PATCH',
      body: { name: 'Apparel & Fashion' },
    })
    const details = await send(baseUrl, employee, `/api/v1/vendors/${vendor(created.body).id}`)
    const stored = await Category.findById(apparelId)
    const missing = await send(baseUrl, admin, '/api/v1/categories/507f1f77bcf86cd799439011', {
      method: 'PATCH',
      body: { name: 'Missing Category' },
    })
    const malformed = await send(baseUrl, admin, '/api/v1/categories/not-an-id', {
      method: 'PATCH',
      body: { name: 'Bad Id' },
    })
    const employeeRename = await send(baseUrl, employee, `/api/v1/categories/${bagsId}`, {
      method: 'PATCH',
      body: { name: 'Carry Bags' },
    })

    assert.equal(renamed.status, 200)
    assert.equal(category(renamed.body).id, apparelId)
    assert.equal(vendor(details.body).categories?.[0]?.id, apparelId)
    assert.equal(vendor(details.body).categories?.[0]?.name, 'Apparel & Fashion')
    assert.equal(stored?._id.toString(), apparelId)
    assert.equal(missing.status, 404)
    assert.equal(malformed.status, 400)
    assert.equal(employeeRename.status, 403)
  })

  it('deactivates categories without removing existing vendor associations', async () => {
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    const retired = await send(baseUrl, admin, '/api/v1/categories', {
      method: 'POST',
      body: { name: 'Retired Gifts' },
    })
    const retiredId = category(retired.body).id ?? ''
    const created = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: vendorInput({
        companyName: 'Retired Supplies',
        mobileNumber: '+919800000222',
        categoryIds: [bagsId, retiredId],
      }),
    })
    const vendorId = vendor(created.body).id ?? ''
    await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/status`, {
      method: 'PATCH',
      body: { status: 'inactive' },
    })
    const deactivated = await send(baseUrl, admin, `/api/v1/categories/${retiredId}/status`, {
      method: 'PATCH',
      body: { isActive: false },
    })
    const repeated = await send(baseUrl, admin, `/api/v1/categories/${retiredId}/status`, {
      method: 'PATCH',
      body: { isActive: false },
    })
    const employeeList = await send(baseUrl, employee, '/api/v1/categories')
    const employeeAll = await send(baseUrl, employee, '/api/v1/categories?status=all')
    const browsed = await send(baseUrl, employee, '/api/v1/categories?counts=true')
    const browsedSearch = await send(baseUrl, employee, '/api/v1/categories?counts=true&search=kitchen')
    const browsedInactive = await send(baseUrl, employee, '/api/v1/categories?counts=true&status=inactive')
    const employeeStatus = await send(baseUrl, employee, `/api/v1/categories/${retiredId}/status`, {
      method: 'PATCH',
      body: { isActive: true },
    })
    const adminActive = await send(baseUrl, admin, '/api/v1/categories?status=active')
    const employeeEdit = await send(baseUrl, employee, `/api/v1/vendors/${vendorId}`, {
      method: 'PATCH',
      body: { city: 'Hyderabad' },
    })
    const edited = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}`, {
      method: 'PATCH',
      body: { city: 'Hyderabad' },
    })
    const employeeRetain = await send(baseUrl, employee, `/api/v1/vendors/${vendorId}`, {
      method: 'PATCH',
      body: { categoryIds: [bagsId, retiredId] },
    })
    const retained = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}`, {
      method: 'PATCH',
      body: { categoryIds: [bagsId, retiredId] },
    })
    const otherInactive = await send(baseUrl, admin, '/api/v1/categories', {
      method: 'POST',
      body: { name: 'Closed Line' },
    })
    await send(baseUrl, admin, `/api/v1/categories/${category(otherInactive.body).id}/status`, {
      method: 'PATCH',
      body: { isActive: false },
    })
    const employeeInactive = await send(baseUrl, employee, `/api/v1/vendors/${vendorId}`, {
      method: 'PATCH',
      body: { categoryIds: [bagsId, retiredId, category(otherInactive.body).id] },
    })
    const addedInactive = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}`, {
      method: 'PATCH',
      body: { categoryIds: [bagsId, retiredId, category(otherInactive.body).id] },
    })
    const historical = await send(baseUrl, employee, '/api/v1/vendors/filter-options?country=India')
    const historicalCategories = (
      historical.body.data as { categories: Array<{ name: string }> }
    ).categories
    const reactivated = await send(baseUrl, admin, `/api/v1/categories/${retiredId}/status`, {
      method: 'PATCH',
      body: { isActive: true },
    })
    const selectable = await send(baseUrl, employee, '/api/v1/categories')
    const counted = categories(adminActive.body).find((entry) => entry.id === bagsId)

    assert.equal(deactivated.status, 200)
    assert.equal(category(deactivated.body).isActive, false)
    assert.equal(category(deactivated.body).vendorCount, 1)
    assert.equal(repeated.status, 200)
    const browsedRows = categories(browsed.body)
    const bags = browsedRows.find((entry) => entry.id === bagsId)
    const kitchen = browsedRows.find((entry) => entry.name === 'Kitchenware')

    assert.equal(categories(employeeList.body).some((entry) => entry.id === retiredId), false)
    assert.equal(categories(employeeList.body).every((entry) => entry.vendorCount === undefined), true)
    assert.equal(employeeAll.status, 403)
    assert.equal(browsed.status, 200)
    assert.equal(browsedRows.some((entry) => entry.id === retiredId), false)
    assert.equal(browsedRows.every((entry) => typeof entry.vendorCount === 'number' && entry.createdAt === undefined), true)
    assert.equal(kitchen?.vendorCount, 0)
    assert.equal((bags?.vendorCount ?? 0) >= 1, true)
    assert.equal(categories(browsedSearch.body).some((entry) => entry.name === 'Kitchenware'), true)
    assert.equal(categories(browsedSearch.body).some((entry) => entry.name === 'Bags'), false)
    assert.equal(browsedInactive.status, 403)
    assert.equal(employeeStatus.status, 403)
    assert.equal(employeeEdit.status, 403)
    assert.equal(vendor(edited.body).city, 'Hyderabad')
    assert.equal(vendor(edited.body).categories?.some((entry) => entry.id === retiredId), true)
    assert.equal(employeeRetain.status, 403)
    assert.equal(retained.status, 200)
    assert.equal(employeeInactive.status, 403)
    assert.equal(addedInactive.status, 400)
    assert.equal(historicalCategories.some((entry) => entry.name === 'Retired Gifts'), true)
    assert.equal(reactivated.status, 200)
    assert.equal(categories(selectable.body).some((entry) => entry.name === 'Retired Gifts'), true)
    assert.equal(counted?.vendorCount, 1)
    assert.equal(typeof counted?.createdAt, 'string')
  })

  it('searches and filters the shared vendor directory', async () => {
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'second@example.com', employeePassword)
    const searchware = await send(baseUrl, admin, '/api/v1/categories', {
      method: 'POST',
      body: { name: 'Searchware' },
    })
    const searchwareId = category(searchware.body).id ?? ''
    const created = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: vendorInput({
        companyName: 'Globex Merch',
        contactPerson: 'Rahul Search',
        mobileNumber: '+1 (202) 555-0199',
        email: 'buyer@search.test',
        country: 'Searchia',
        state: 'Search State',
        city: 'Search City',
        categoryIds: [searchwareId],
      }),
    })
    await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: vendorInput({
        companyName: 'A.B+ Gifts',
        mobileNumber: '+919800000333',
        country: 'India',
        state: 'Telangana',
        city: 'Hyderabad',
        categoryIds: [bagsId],
      }),
    })
    await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: vendorInput({
        companyName: 'AxBx Gifts',
        mobileNumber: '+919800000444',
        country: 'Vietnam',
        categoryIds: [apparelId],
      }),
    })
    const byCompany = await send(baseUrl, employee, '/api/v1/vendors?search=glob')
    const byContact = await send(baseUrl, employee, '/api/v1/vendors?search=RAHUL')
    const globexId = vendor(created.body).id ?? ''
    await Vendor.updateOne({ _id: globexId }, { $set: { whatsappNumber: '+61 2 9374 4000' } })
    const byPhone = await send(baseUrl, employee, '/api/v1/vendors?search=2025550199')
    const byWhatsapp = await send(baseUrl, employee, '/api/v1/vendors?search=9374%204000')
    const globexDetails = await send(baseUrl, employee, `/api/v1/vendors/${globexId}`)
    const byEmail = await send(baseUrl, employee, '/api/v1/vendors?search=buyer@search')
    const byCategory = await send(baseUrl, employee, '/api/v1/vendors?search=searchwa')
    const byPlace = await send(baseUrl, employee, '/api/v1/vendors?search=search%20city')
    const literal = await send(baseUrl, employee, '/api/v1/vendors?search=A.B%2B')
    const wildcard = await send(baseUrl, employee, '/api/v1/vendors?search=.*')
    const emptySearch = await send(baseUrl, employee, '/api/v1/vendors?search=%20%20')
    const none = await send(baseUrl, employee, '/api/v1/vendors?search=zzzz-no-vendor')
    const injected = await send(
      baseUrl,
      employee,
      `/api/v1/vendors?search=${encodeURIComponent('{"$gt":""}')}`,
    )
    const oneCategory = await send(baseUrl, employee, `/api/v1/vendors?categoryId=${searchwareId}`)
    const eitherCategory = await send(
      baseUrl,
      employee,
      `/api/v1/vendors?categoryId=${searchwareId},${bagsId}&limit=100`,
    )
    const combined = await send(
      baseUrl,
      employee,
      `/api/v1/vendors?categoryId=${bagsId}&country=india&status=active&city=Hyderabad`,
    )
    const withSearch = await send(
      baseUrl,
      employee,
      '/api/v1/vendors?search=globex&country=Searchia&state=search%20state',
    )
    const paged = await send(baseUrl, employee, '/api/v1/vendors?country=India&limit=1&page=1')
    const pageTwo = await send(baseUrl, employee, '/api/v1/vendors?country=India&limit=1&page=2')
    const badSort = await send(baseUrl, employee, '/api/v1/vendors?sortBy=moq')
    const badLimit = await send(baseUrl, employee, '/api/v1/vendors?limit=101')
    const badCategory = await send(baseUrl, employee, '/api/v1/vendors?categoryId=not-an-id')
    const anonymousSearch = await send(baseUrl, cookieJar(), '/api/v1/vendors?search=glob')
    const names = (response: { body: ApiBody }) => vendors(response.body).map((entry) => entry.companyName)

    assert.deepEqual(names(byCompany), ['Globex Merch'])
    assert.deepEqual(names(byContact), ['Globex Merch'])
    assert.deepEqual(names(byPhone), ['Globex Merch'])
    assert.equal(names(byWhatsapp).includes('Globex Merch'), false)
    assert.equal(JSON.stringify(globexDetails.body).includes('whatsappNumber'), false)
    assert.equal(
      (await Vendor.findById(globexId).select('whatsappNumber').lean<{ whatsappNumber?: string }>())?.whatsappNumber,
      '+61 2 9374 4000',
    )
    assert.deepEqual(names(byEmail), ['Globex Merch'])
    assert.deepEqual(names(byCategory), ['Globex Merch'])
    assert.deepEqual(names(byPlace), ['Globex Merch'])
    assert.deepEqual(names(literal), ['A.B+ Gifts'])
    assert.equal(vendors(wildcard.body).some((entry) => entry.companyName === 'Globex Merch'), false)
    assert.equal(emptySearch.status, 200)
    assert.equal((emptySearch.body.pagination?.total ?? 0) > 1, true)
    assert.equal(none.status, 200)
    assert.deepEqual(vendors(none.body), [])
    assert.equal(injected.status, 200)
    assert.deepEqual(vendors(injected.body), [])
    assert.throws(() => listVendorsSchema.parse({ search: { $gt: '' } }))
    assert.throws(() => listVendorsSchema.parse({ country: { $ne: null } }))
    assert.throws(() => listVendorsSchema.parse({ categoryId: { $gt: '' } }))
    assert.deepEqual(names(oneCategory), ['Globex Merch'])
    assert.equal(names(eitherCategory).includes('Globex Merch'), true)
    assert.equal(names(eitherCategory).includes('A.B+ Gifts'), true)
    assert.equal(names(eitherCategory).includes('AxBx Gifts'), false)
    assert.deepEqual(names(combined), ['A.B+ Gifts'])
    assert.deepEqual(names(withSearch), ['Globex Merch'])
    const india = await send(baseUrl, employee, '/api/v1/vendors?country=India&limit=100')
    assert.equal(paged.body.pagination?.total, vendors(india.body).length)
    assert.equal(paged.body.pagination?.limit, 1)
    assert.equal(vendors(paged.body).length, 1)
    assert.equal(vendors(pageTwo.body).length, 1)
    assert.notEqual(vendors(pageTwo.body)[0]?.id, vendors(paged.body)[0]?.id)
    assert.equal(badSort.status, 400)
    assert.equal(badLimit.status, 400)
    assert.equal(badCategory.status, 400)
    assert.equal(anonymousSearch.status, 401)
    assert.equal(vendor(created.body).id !== undefined, true)
  })

  it('returns dependent filter options and keeps shared search available', async () => {
    const admin = await login(baseUrl, 'admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'employee@example.com', employeePassword)
    await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: vendorInput({
        companyName: 'Alpha Sort',
        mobileNumber: '+919800000555',
        country: 'Sortland',
        state: 'Alpha State',
        city: 'Alpha City',
      }),
    })
    await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: vendorInput({
        companyName: 'Beta Sort',
        mobileNumber: '+919800000666',
        country: 'Sortland',
        state: 'Beta State',
        city: 'Beta City',
        categoryIds: [bagsId],
      }),
    })
    const first = await send(baseUrl, employee, '/api/v1/vendors?country=Sortland&sortBy=companyName&sortOrder=asc&limit=100')
    const second = await send(baseUrl, employee, '/api/v1/vendors?country=Sortland&sortBy=companyName&sortOrder=asc&limit=100')
    const options = await send(baseUrl, employee, '/api/v1/vendors/filter-options?country=Sortland&state=Alpha%20State')
    const narrowed = options.body.data as {
      countries: string[]
      states: string[]
      cities: string[]
      categories: Array<{ name: string }>
    }
    await User.updateOne({ email: 'second@example.com' }, { isActive: false })
    const inactiveJar = cookieJar()
    await prepare(baseUrl, inactiveJar)
    const signedOut = await send(baseUrl, inactiveJar, '/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'second@example.com', password: employeePassword },
    })
    const employeeSearch = await send(baseUrl, employee, '/api/v1/vendors?search=rename%20supplies')

    assert.deepEqual(
      vendors(first.body).map((entry) => entry.companyName),
      ['Alpha Sort', 'Beta Sort'],
    )
    assert.deepEqual(
      vendors(second.body).map((entry) => entry.companyName),
      vendors(first.body).map((entry) => entry.companyName),
    )
    assert.equal(narrowed.countries.includes('India'), true)
    assert.equal(narrowed.countries.includes('Sortland'), true)
    assert.equal(narrowed.states.includes('Telangana'), false)
    assert.deepEqual(narrowed.states, ['Alpha State', 'Beta State'])
    assert.deepEqual(narrowed.cities, ['Alpha City'])
    assert.equal(narrowed.categories.some((entry) => entry.name === 'Apparel & Fashion'), true)
    assert.equal(narrowed.categories.some((entry) => entry.name === 'Bags'), false)
    assert.equal(signedOut.status, 401)
    assert.equal(vendors(employeeSearch.body).some((entry) => entry.companyName === 'Rename Supplies'), true)
  })
})
