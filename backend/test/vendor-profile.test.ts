import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { createApp } from '../src/app.js'
import { testDatabaseName } from '../src/config/mongo-uri.js'
import { developmentCategories } from '../src/modules/categories/category.seed.js'
import { hashPassword } from '../src/modules/auth/passwords.js'
import { Category } from '../src/modules/categories/category.model.js'
import { DocumentModel } from '../src/modules/documents/document.model.js'
import { User } from '../src/modules/users/user.model.js'
import { useBankDetailsKey } from '../src/modules/vendors/bank-details.js'
import { Vendor } from '../src/modules/vendors/vendor.model.js'
import { redactSensitive } from '../src/utils/redact.js'

const adminPassword = 'admin-password-123'
const employeePassword = 'employee-password-1'
const bankKey = randomBytes(32).toString('base64')
const bankText = 'Account 884422 ShelfMerch vendor bank'

type ApiBody = {
  success?: boolean
  message?: string
  data?: Record<string, unknown> | Array<Record<string, unknown>>
  warnings?: { duplicates: Array<{ matchedOn: string[] }> }
  pagination?: { total: number }
  details?: Array<{ path: string; message: string }>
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
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as ApiBody) : {},
    text,
    headers: response.headers,
  }
}

const login = async (baseUrl: string, email: string, password: string) => {
  const jar = cookieJar()
  const csrf = await send(baseUrl, jar, '/api/v1/auth/csrf')
  assert.equal(csrf.status, 200)
  const response = await send(baseUrl, jar, '/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
  })
  assert.equal(response.status, 200)
  return jar
}

const record = (body: ApiBody): Record<string, unknown> => body.data as Record<string, unknown>

describe('vendor business profile', { concurrency: false }, () => {
  let memory: MongoMemoryServer
  let baseUrl = ''
  let server: ReturnType<ReturnType<typeof createApp>['listen']>
  let apparelId = ''
  let adminId = ''

  before(async () => {
    useBankDetailsKey(bankKey)
    memory = await MongoMemoryServer.create({ instance: { dbName: testDatabaseName } })
    await mongoose.connect(memory.getUri(), {
      dbName: testDatabaseName,
      autoIndex: true,
      serverSelectionTimeoutMS: 10000,
    })
    if (mongoose.connection.name !== testDatabaseName) {
      throw new Error('Refusing to run vendor profile tests outside the isolated test database')
    }
    const [apparel, admin] = await Promise.all([
      Category.create({ name: 'Apparel', isActive: true }),
      User.create({
        name: 'Profile Admin',
        email: 'profile-admin@example.com',
        passwordHash: await hashPassword(adminPassword),
        role: 'admin',
        isActive: true,
      }),
      User.create({
        name: 'Profile Employee',
        email: 'profile-employee@example.com',
        passwordHash: await hashPassword(employeePassword),
        role: 'employee',
        isActive: true,
      }),
    ])
    apparelId = apparel._id.toString()
    adminId = admin._id.toString()
    const app = createApp()
    server = app.listen(0)
    await once(server, 'listening')
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  after(async () => {
    useBankDetailsKey(undefined)
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
    await mongoose.disconnect()
    if (memory) await memory.stop()
  })

  it('creates a vendor from a company name and categories, then clears optional values', async () => {
    const admin = await login(baseUrl, 'profile-admin@example.com', adminPassword)
    const created = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: { companyName: 'Sheet Vendor', pinCode: '500081', categoryIds: [apparelId] },
    })
    const id = String(record(created.body).id)
    const filled = await send(baseUrl, admin, `/api/v1/vendors/${id}`, {
      method: 'PATCH',
      body: {
        mobileNumber: '0091-9876543210 / +44 20 7946 0958',
        pinCode: '400001',
        taxRegistrationNumber: 'GB 123 4567 89',
        productsOffered: 'T-shirts, Polo shirts, Hoodies and Jackets',
        productLink: 'https://example.com/catalog',
      },
    })
    const cleared = await send(baseUrl, admin, `/api/v1/vendors/${id}`, {
      method: 'PATCH',
      body: { mobileNumber: null, pinCode: null, country: '', productsOffered: null, productLink: '' },
    })
    const saved = record(filled.body)
    const empty = record(cleared.body)

    assert.equal(created.status, 201)
    assert.equal(record(created.body).mobileNumber, null)
    assert.equal(record(created.body).country, null)
    assert.equal(record(created.body).status, 'active')
    assert.equal(saved.mobileNumber, '0091-9876543210 / +44 20 7946 0958')
    assert.equal(saved.taxRegistrationNumber, 'GB 123 4567 89')
    assert.equal(cleared.status, 200)
    assert.equal(empty.mobileNumber, null)
    assert.equal(record(created.body).pinCode, '500081')
    assert.equal(saved.pinCode, '400001')
    assert.equal(empty.pinCode, null)
    assert.equal(empty.country, null)
    assert.equal(empty.productsOffered, null)
    assert.equal(empty.productLink, null)
    assert.equal(empty.taxRegistrationNumber, 'GB 123 4567 89')
    assert.deepEqual(
      (saved.categories as Array<{ id: string }>).map((category) => category.id),
      [apparelId],
    )
  })

  it('rejects unsafe links and invalid tax or phone values without dropping extra numbers', async () => {
    const admin = await login(baseUrl, 'profile-admin@example.com', adminPassword)
    const scriptLink = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Unsafe Link',
        categoryIds: [apparelId],
        productLink: 'javascript:alert(1)',
      },
    })
    const dataLink = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Data Link',
        categoryIds: [apparelId],
        productLink: 'data:text/html,hello',
      },
    })
    const tax = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: { companyName: 'Bad Tax', categoryIds: [apparelId], taxRegistrationNumber: '---' },
    })
    const phone = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: { companyName: 'Bad Phone', categoryIds: [apparelId], mobileNumber: 'call the office' },
    })
    const retired = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: { companyName: 'Retired Group', categoryIds: [apparelId], groupName: 'Sourcing Desk' },
    })
    const alternate = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Alternate Contact Vendor',
        categoryIds: [apparelId],
        alternateContactPerson: 'Second Owner',
        alternateMobileNumber: '+1 (415) 555-0199, +1 (415) 555-0100',
      },
    })
    const whatsapp = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Retired WhatsApp',
        categoryIds: [apparelId],
        whatsappNumber: '+61 2 9374 4000',
      },
    })

    assert.equal(scriptLink.status, 400)
    assert.equal(dataLink.status, 400)
    assert.equal(tax.status, 400)
    assert.equal(phone.status, 400)
    assert.equal(retired.status, 400)
    assert.equal(alternate.status, 201)
    assert.equal(record(alternate.body).alternateContactPerson, 'Second Owner')
    assert.equal(record(alternate.body).alternateMobileNumber, '+1 (415) 555-0199, +1 (415) 555-0100')
    assert.equal(whatsapp.status, 400)
  })

  it('searches products, contacts, and tax numbers, and ignores missing contact duplicates', async () => {
    const admin = await login(baseUrl, 'profile-admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'profile-employee@example.com', employeePassword)
    const rejected = await send(baseUrl, employee, '/api/v1/vendors', {
      method: 'POST',
      body: { companyName: 'Employee Cannot Create', categoryIds: [apparelId] },
    })
    const first = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Textile House',
        categoryIds: [apparelId],
        productsOffered: 'T-shirts, Polo shirts, Hoodies and Jackets',
        contactPerson: 'Meera Nair',
        taxRegistrationNumber: '29ABCDE1234F1Z5',
      },
    })
    const second = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: { companyName: 'Another Textile', categoryIds: [apparelId] },
    })
    const hoodies = await send(baseUrl, employee, '/api/v1/vendors?search=hoodies&limit=100')
    const contact = await send(baseUrl, employee, '/api/v1/vendors?search=meera&limit=100')
    const tax = await send(baseUrl, employee, '/api/v1/vendors?search=29ABCDE1234F1Z5&limit=100')
    const names = (body: ApiBody) =>
      (body.data as Array<{ companyName: string }>).map((entry) => entry.companyName)

    assert.equal(rejected.status, 403)
    assert.equal(first.status, 201)
    assert.equal(second.status, 201)
    assert.deepEqual(first.body.warnings?.duplicates ?? [], [])
    assert.equal(names(hoodies.body).includes('Textile House'), true)
    assert.equal(names(hoodies.body).includes('Another Textile'), false)
    assert.equal(names(contact.body).includes('Textile House'), true)
    assert.equal(names(tax.body).includes('Textile House'), true)
  })

  it('keeps bank details encrypted and readable by active employees', async () => {
    const admin = await login(baseUrl, 'profile-admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'profile-employee@example.com', employeePassword)
    const created = await send(baseUrl, admin, '/api/v1/vendors', {
      method: 'POST',
      body: {
        companyName: 'Secure Payments',
        categoryIds: [apparelId],
        bankDetails: bankText,
      },
    })
    const id = String(record(created.body).id)
    const listed = await send(baseUrl, employee, '/api/v1/vendors?search=Secure%20Payments&limit=20')
    const employeeDetail = await send(baseUrl, employee, `/api/v1/vendors/${id}`)
    const adminDetail = await send(baseUrl, admin, `/api/v1/vendors/${id}`)
    const employeeReveal = await send(baseUrl, employee, `/api/v1/vendors/${id}/bank-details`)
    const adminReveal = await send(baseUrl, admin, `/api/v1/vendors/${id}/bank-details`)
    const anonymousReveal = await send(baseUrl, cookieJar(), `/api/v1/vendors/${id}/bank-details`)
    const searched = await send(baseUrl, admin, `/api/v1/vendors?search=${encodeURIComponent('884422')}&limit=20`)
    const employeeWrite = await send(baseUrl, employee, `/api/v1/vendors/${id}`, {
      method: 'PATCH',
      body: { companyName: 'Renamed by employee', bankDetails: 'employee should not write this' },
    })
    const ordinary = await send(baseUrl, employee, `/api/v1/vendors/${id}`, {
      method: 'PATCH',
      body: { city: 'Surat' },
    })
    await User.updateOne({ email: 'profile-employee@example.com' }, { isActive: false })
    const inactiveReveal = await send(baseUrl, employee, `/api/v1/vendors/${id}/bank-details`)
    await User.updateOne({ email: 'profile-employee@example.com' }, { isActive: true })
    const afterEmployee = await send(baseUrl, admin, `/api/v1/vendors/${id}`)
    const stored = await Vendor.findById(id).select('bankDetailsCipher').lean<{ bankDetailsCipher?: string }>()
    const cleared = await send(baseUrl, admin, `/api/v1/vendors/${id}`, {
      method: 'PATCH',
      body: { bankDetails: null },
    })
    const clearedDetail = await send(baseUrl, admin, `/api/v1/vendors/${id}`)
    const clearedReveal = await send(baseUrl, admin, `/api/v1/vendors/${id}/bank-details`)
    const csrf = await send(baseUrl, admin, `/api/v1/vendors/${id}`, {
      method: 'PATCH',
      csrf: false,
      body: { moq: '12 pieces' },
    })

    assert.equal(created.status, 201)
    assert.equal(JSON.stringify(created.body).includes('bankDetails'), false)
    assert.equal(JSON.stringify(listed.body).includes(bankText), false)
    assert.equal(JSON.stringify(listed.body).includes('bankDetails'), false)
    assert.equal(JSON.stringify(employeeDetail.body).includes(bankText), false)
    assert.equal(JSON.stringify(adminDetail.body).includes(bankText), false)
    assert.equal(record(employeeDetail.body).bankDetails, undefined)
    assert.equal(record(adminDetail.body).bankDetails, undefined)
    assert.equal(record(employeeDetail.body).bankDetailsState, 'available')
    assert.equal(record(adminDetail.body).bankDetailsState, 'available')
    assert.equal(employeeReveal.status, 200)
    assert.equal(adminReveal.status, 200)
    assert.equal(record(employeeReveal.body).bankDetails, bankText)
    assert.equal(record(adminReveal.body).bankDetails, bankText)
    assert.equal(employeeReveal.headers.get('cache-control'), 'no-store')
    assert.equal(JSON.stringify(employeeReveal.body).includes('bankDetailsCipher'), false)
    assert.equal(anonymousReveal.status, 401)
    assert.equal(inactiveReveal.status, 401)
    assert.equal(searched.body.pagination?.total, 0)
    assert.equal(employeeWrite.status, 403)
    assert.equal(ordinary.status, 403)
    assert.equal(record(afterEmployee.body).companyName, 'Secure Payments')
    assert.equal(record(afterEmployee.body).city, null)
    assert.equal(record(employeeReveal.body).bankDetails, bankText)
    assert.ok(stored?.bankDetailsCipher)
    assert.equal(stored.bankDetailsCipher?.includes(bankText), false)
    assert.equal(cleared.status, 200)
    assert.equal(record(clearedDetail.body).bankDetails, undefined)
    assert.equal(record(clearedDetail.body).bankDetailsState, 'empty')
    assert.equal(record(clearedReveal.body).bankDetails, null)
    assert.equal(record(clearedReveal.body).bankDetailsState, 'empty')
    assert.equal(csrf.status, 403)
  })

  it('refuses bank detail writes when encryption is not configured', async () => {
    const admin = await login(baseUrl, 'profile-admin@example.com', adminPassword)
    useBankDetailsKey(null)
    let created: Awaited<ReturnType<typeof send>>
    let withoutBank: Awaited<ReturnType<typeof send>>

    try {
      created = await send(baseUrl, admin, '/api/v1/vendors', {
        method: 'POST',
        body: { companyName: 'Unencrypted Bank', categoryIds: [apparelId], bankDetails: 'do not store' },
      })
      withoutBank = await send(baseUrl, admin, '/api/v1/vendors', {
        method: 'POST',
        body: { companyName: 'No Bank Yet', categoryIds: [apparelId] },
      })
    } finally {
      useBankDetailsKey(bankKey)
    }

    assert.equal(created.status, 503)
    assert.equal(created.body.message, 'Bank detail storage is not configured.')
    assert.equal(created.text.includes('do not store'), false)
    assert.equal(withoutBank.status, 201)
  })

  it('reads an older vendor record and keeps its category and document', async () => {
    const admin = await login(baseUrl, 'profile-admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'profile-employee@example.com', employeePassword)
    const legacyId = new mongoose.Types.ObjectId()
    await Vendor.collection.insertOne({
      _id: legacyId,
      companyName: 'Legacy Sheet Vendor',
      mobileNumber: '+919800000777',
      whatsappNumber: '+61 2 9374 4000',
      country: 'India',
      categoryIds: [new mongoose.Types.ObjectId(apparelId)],
      status: 'active',
      createdBy: new mongoose.Types.ObjectId(adminId),
      updatedBy: new mongoose.Types.ObjectId(adminId),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    })
    await DocumentModel.create({
      vendorId: legacyId,
      fileName: 'legacy-catalog.pdf',
      documentType: 'catalog',
      mimeType: 'application/pdf',
      fileSize: 128,
      s3Key: `vendors/${legacyId.toString()}/legacy.pdf`,
      uploadedBy: adminId,
    })
    const details = await send(baseUrl, employee, `/api/v1/vendors/${legacyId.toString()}`)
    const rejected = await send(baseUrl, employee, `/api/v1/vendors/${legacyId.toString()}`, {
      method: 'PATCH',
      body: { productsOffered: 'Caps' },
    })
    const edited = await send(baseUrl, admin, `/api/v1/vendors/${legacyId.toString()}`, {
      method: 'PATCH',
      body: { productsOffered: 'Caps' },
    })
    const documents = await DocumentModel.countDocuments({ vendorId: legacyId })
    const saved = await Vendor.findById(legacyId).select('categoryIds productsOffered whatsappNumber').lean<{
      categoryIds: mongoose.Types.ObjectId[]
      productsOffered?: string
      whatsappNumber?: string
    }>()
    const hiddenWhatsapp = await send(baseUrl, employee, '/api/v1/vendors?search=9374%204000')
    const foundMobile = await send(baseUrl, employee, '/api/v1/vendors?search=9800000777')
    const listedNames = (body: ApiBody) =>
      (Array.isArray(body.data) ? body.data : []).map((item) => String(item.companyName ?? ''))

    assert.equal(details.status, 200)
    assert.equal(record(details.body).productsOffered, null)
    assert.equal(record(details.body).mobileNumber, '+919800000777')
    assert.equal(JSON.stringify(details.body).includes('whatsappNumber'), false)
    assert.equal(rejected.status, 403)
    assert.equal(edited.status, 200)
    assert.equal(documents, 1)
    assert.equal(saved?.productsOffered, 'Caps')
    assert.equal(saved?.whatsappNumber, '+61 2 9374 4000')
    assert.equal(saved?.categoryIds[0]?.toString(), apparelId)
    assert.equal(listedNames(hiddenWhatsapp.body).includes('Legacy Sheet Vendor'), false)
    assert.equal(listedNames(foundMobile.body).includes('Legacy Sheet Vendor'), true)
  })

  it('redacts bank details and prepares the spreadsheet categories without seeding a database', () => {
    const leaked = redactSensitive(
      `BANK_DETAILS_KEY=${bankKey} {"bankDetails":"${bankText}"} v1:AAAAAAAAAAAAAAAA:BBBBBBBBBBBBBBBB:CCCCCCCCCCCCCCCC`,
    )

    assert.equal(leaked.includes(bankKey), false)
    assert.equal(leaked.includes(bankText), false)
    assert.equal(leaked.includes('v1:AAAAAAAA'), false)
    for (const name of ['T-Shirts', 'Mugs', 'Caps', 'Aprons', 'Employee Kits', 'Hoodies', 'Backpacks', 'Packaging']) {
      assert.equal(developmentCategories.includes(name as (typeof developmentCategories)[number]), true)
    }
  })
})
