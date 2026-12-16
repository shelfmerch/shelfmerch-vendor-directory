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
import { DocumentModel } from '../src/modules/documents/document.model.js'
import { DocumentUpload } from '../src/modules/documents/upload.model.js'
import {
  contentDisposition,
  useObjectStorage,
  type ObjectStorage,
  type StoredObject,
  type UploadAuthorization,
} from '../src/modules/documents/storage.js'
import { redactSensitive } from '../src/utils/redact.js'
import { User } from '../src/modules/users/user.model.js'
import { Vendor } from '../src/modules/vendors/vendor.model.js'

const adminPassword = 'admin-password-123'
const employeePassword = 'employee-password-1'

type ApiBody = {
  success?: boolean
  message?: string
  data?: {
    id?: string
    uploadId?: string
    url?: string
    fields?: Record<string, string>
    fileName?: string
    mimeType?: string
    s3Key?: string
    uploadedBy?: { name?: string }
  }
}

class FakeStorage implements ObjectStorage {
  objects = new Map<string, { body: Buffer; contentType: string }>()
  failPost = false
  failDelete = false

  async presignPost(input: {
    key: string
    contentType: string
    maxBytes: number
    expiresInSeconds: number
  }): Promise<UploadAuthorization> {
    if (this.failPost) {
      throw new Error('AWS_SECRET_ACCESS_KEY=super-secret-value')
    }

    assert.ok(input.maxBytes >= 1)
    assert.equal(input.expiresInSeconds, 600)
    return {
      url: 'https://documents.example.invalid/',
      fields: { key: input.key, 'Content-Type': input.contentType, Policy: 'test-policy' },
    }
  }

  async readObject(key: string): Promise<StoredObject | null> {
    const object = this.objects.get(key)
    if (!object) return null
    return { contentLength: object.body.length, contentType: object.contentType, body: object.body }
  }

  async deleteObject(key: string): Promise<'deleted' | 'missing'> {
    if (this.failDelete) {
      throw new Error('delete failed')
    }

    if (!this.objects.delete(key)) return 'missing'
    return 'deleted'
  }

  async presignGet(input: {
    key: string
    responseContentDisposition: string
  }): Promise<string> {
    return `https://documents.example.invalid/${input.key}?X-Amz-Signature=test-signature&response=${encodeURIComponent(input.responseContentDisposition)}`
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
  const response = await fetch(new URL(requestPath, baseUrl), {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  storeCookies(jar, response)
  const text = await response.text()
  const body = text ? (JSON.parse(text) as ApiBody) : {}
  return { status: response.status, body, raw: text }
}

const login = async (baseUrl: string, email: string, password: string) => {
  const jar = cookieJar()
  await send(baseUrl, jar, '/api/v1/auth/csrf')
  const response = await send(baseUrl, jar, '/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
  })
  assert.equal(response.status, 200)
  return jar
}

const pdf = Buffer.from('%PDF-1.4\n%catalog')
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
const xls = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00])

const zipEntry = (name: string, data: string): Buffer => {
  const nameBuf = Buffer.from(name)
  const dataBuf = Buffer.from(data)
  const header = Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50, 0)
  header.writeUInt16LE(20, 4)
  header.writeUInt32LE(dataBuf.length, 18)
  header.writeUInt32LE(dataBuf.length, 22)
  header.writeUInt16LE(nameBuf.length, 26)
  return Buffer.concat([header, nameBuf, dataBuf])
}

const xlsx = Buffer.concat([
  zipEntry('[Content_Types].xml', 'spreadsheetml'),
  zipEntry('xl/workbook.xml', '<workbook/>'),
])

describe('vendor documents', { concurrency: false }, () => {
  let memory: MongoMemoryServer
  let baseUrl = ''
  let server: ReturnType<ReturnType<typeof createApp>['listen']>
  let vendorId = ''
  let otherVendorId = ''
  const storage = new FakeStorage()

  before(async () => {
    memory = await MongoMemoryServer.create({ instance: { dbName: testDatabaseName } })
    await mongoose.connect(memory.getUri(), {
      dbName: testDatabaseName,
      autoIndex: true,
      serverSelectionTimeoutMS: 10000,
    })
    if (mongoose.connection.name !== testDatabaseName) {
      throw new Error('Refusing to run document tests outside the isolated test database')
    }
    useObjectStorage(storage)
    const category = await Category.create({ name: 'Apparel', isActive: true })
    const admin = await User.create({
      name: 'Admin Example',
      email: 'docs-admin@example.com',
      passwordHash: await hashPassword(adminPassword),
      role: 'admin',
      isActive: true,
    })
    await User.create({
      name: 'Employee Example',
      email: 'docs-employee@example.com',
      passwordHash: await hashPassword(employeePassword),
      role: 'employee',
      isActive: true,
    })
    await User.create({
      name: 'Second Employee',
      email: 'docs-second@example.com',
      passwordHash: await hashPassword(employeePassword),
      role: 'employee',
      isActive: true,
    })
    await User.create({
      name: 'Inactive Employee',
      email: 'docs-inactive@example.com',
      passwordHash: await hashPassword(employeePassword),
      role: 'employee',
      isActive: false,
    })
    const vendor = await Vendor.create({
      companyName: 'Document Supplies',
      mobileNumber: '+1 (415) 555-0111',
      country: 'United States',
      categoryIds: [category._id],
      createdBy: admin._id,
      updatedBy: admin._id,
    })
    const other = await Vendor.create({
      companyName: 'Other Supplies',
      mobileNumber: '+1 (415) 555-0112',
      country: 'United States',
      categoryIds: [category._id],
      createdBy: admin._id,
      updatedBy: admin._id,
    })
    vendorId = vendor._id.toString()
    otherVendorId = other._id.toString()
    const app = createApp()
    server = app.listen(0)
    await once(server, 'listening')
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  after(async () => {
    useObjectStorage(null)
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
    }
    await mongoose.disconnect()
    if (memory) await memory.stop()
  })

  const authorize = async (
    jar: Map<string, string>,
    file: { fileName: string; mimeType: string; fileSize: number; documentType: string },
    id = vendorId,
  ) => send(baseUrl, jar, `/api/v1/vendors/${id}/documents/upload-url`, { method: 'POST', body: file })

  const place = (response: { body: ApiBody }, body: Buffer, contentType: string) => {
    const key = response.body.data?.fields?.key
    assert.ok(key)
    storage.objects.set(key, { body, contentType })
    return key
  }

  it('rejects anonymous, inactive, invalid, and unsafe upload requests', async () => {
    const anonymous = await send(baseUrl, cookieJar(), `/api/v1/vendors/${vendorId}/documents`)
    assert.equal(anonymous.status, 401)
    const admin = await login(baseUrl, 'docs-admin@example.com', adminPassword)
    const missingCsrf = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents/upload-url`, {
      method: 'POST',
      csrf: false,
      body: { fileName: 'catalog.pdf', mimeType: 'application/pdf', fileSize: pdf.length, documentType: 'catalog' },
    })
    assert.equal(missingCsrf.status, 403)
    const badVendor = await authorize(admin, {
      fileName: 'catalog.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf.length,
      documentType: 'catalog',
    }, 'not-an-id')
    assert.equal(badVendor.status, 400)
    const missingVendor = await authorize(admin, {
      fileName: 'catalog.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf.length,
      documentType: 'catalog',
    }, new mongoose.Types.ObjectId().toString())
    assert.equal(missingVendor.status, 404)
    const executable = await authorize(admin, {
      fileName: 'catalog.exe',
      mimeType: 'application/pdf',
      fileSize: 12,
      documentType: 'catalog',
    })
    assert.equal(executable.status, 400)
    const svg = await authorize(admin, {
      fileName: 'logo.svg',
      mimeType: 'image/svg+xml',
      fileSize: 12,
      documentType: 'image',
    })
    assert.equal(svg.status, 400)
    const traversal = await authorize(admin, {
      fileName: '../secret.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf.length,
      documentType: 'catalog',
    })
    assert.equal(traversal.status, 400)
    const disguised = await authorize(admin, {
      fileName: 'price.exe.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf.length,
      documentType: 'catalog',
    })
    assert.equal(disguised.status, 400)
    const tooLarge = await authorize(admin, {
      fileName: 'catalog.pdf',
      mimeType: 'application/pdf',
      fileSize: 51 * 1024 * 1024,
      documentType: 'catalog',
    })
    assert.equal(tooLarge.status, 400)
    assert.equal(JSON.stringify(tooLarge.body).includes('super-secret'), false)
  })

  it('confirms a shared upload and rejects incomplete or mismatched objects', async () => {
    const admin = await login(baseUrl, 'docs-admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'docs-employee@example.com', employeePassword)
    const second = await login(baseUrl, 'docs-second@example.com', employeePassword)
    const employeeUpload = await authorize(employee, {
      fileName: 'denied.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf.length,
      documentType: 'catalog',
    })
    assert.equal(employeeUpload.status, 403)
    const authorized = await authorize(admin, {
      fileName: 'Apparel Catalog.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf.length,
      documentType: 'catalog',
    })
    assert.equal(authorized.status, 201)
    const uploadId = authorized.body.data?.uploadId
    assert.ok(uploadId)
    assert.equal(authorized.body.data?.fields?.key?.startsWith(`vendors/${vendorId}/`), true)
    assert.equal(JSON.stringify(authorized.body).includes('AWS_SECRET'), false)
    const wrongUser = await send(baseUrl, second, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId },
    })
    assert.equal(wrongUser.status, 403)
    const employeeConfirm = await send(baseUrl, employee, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId },
    })
    assert.equal(employeeConfirm.status, 403)
    const wrongVendor = await send(baseUrl, admin, `/api/v1/vendors/${otherVendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId },
    })
    assert.equal(wrongVendor.status, 404)
    const missingObject = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId },
    })
    assert.equal(missingObject.status, 400)
    place(authorized, pdf, 'application/pdf')
    const confirmed = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId },
    })
    assert.equal(confirmed.status, 201)
    assert.equal(confirmed.body.data?.fileName, 'Apparel Catalog.pdf')
    assert.equal(confirmed.body.data?.uploadedBy?.name, 'Admin Example')
    assert.equal(JSON.stringify(confirmed.body).includes('s3Key'), false)
    const repeated = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId },
    })
    assert.equal(repeated.status, 200)
    assert.equal(await DocumentModel.countDocuments({ vendorId }), 1)
    const listed = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents`)
    const shared = await send(baseUrl, second, `/api/v1/vendors/${vendorId}/documents`)
    assert.equal(listed.status, 200)
    assert.equal(shared.status, 200)
    assert.equal(JSON.stringify(listed.body).includes('Apparel Catalog.pdf'), true)
    assert.equal(JSON.stringify(shared.body).includes('s3Key'), false)

    const expiredAuth = await authorize(admin, {
      fileName: 'late.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf.length,
      documentType: 'other',
    })
    await DocumentUpload.updateOne(
      { _id: expiredAuth.body.data?.uploadId },
      { expiresAt: new Date(Date.now() - 1000) },
    )
    place(expiredAuth, pdf, 'application/pdf')
    const expired = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId: expiredAuth.body.data?.uploadId },
    })
    assert.equal(expired.status, 410)

    const mismatchAuth = await authorize(admin, {
      fileName: 'wrong.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf.length,
      documentType: 'catalog',
    })
    place(mismatchAuth, Buffer.alloc(pdf.length, 0x41), 'application/pdf')
    const mismatch = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId: mismatchAuth.body.data?.uploadId },
    })
    assert.equal(mismatch.status, 400)
    assert.equal(storage.objects.has(mismatchAuth.body.data?.fields?.key ?? ''), false)
  })

  it('previews and downloads for every employee and lets only an administrator remove a document', async () => {
    const admin = await login(baseUrl, 'docs-admin@example.com', adminPassword)
    const employee = await login(baseUrl, 'docs-employee@example.com', employeePassword)
    const second = await login(baseUrl, 'docs-second@example.com', employeePassword)
    const imageAuth = await authorize(admin, {
      fileName: 'booth.jpg',
      mimeType: 'image/jpeg',
      fileSize: jpeg.length,
      documentType: 'image',
    })
    place(imageAuth, jpeg, 'image/jpeg')
    const image = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId: imageAuth.body.data?.uploadId },
    })
    const sheetAuth = await authorize(admin, {
      fileName: 'prices.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileSize: xlsx.length,
      documentType: 'price_list',
    })
    place(sheetAuth, xlsx, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    const sheet = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId: sheetAuth.body.data?.uploadId },
    })
    assert.equal(image.status, 201)
    assert.equal(sheet.status, 201)
    const imageId = image.body.data?.id
    const sheetId = sheet.body.data?.id
    assert.ok(imageId && sheetId)
    const preview = await send(baseUrl, second, `/api/v1/documents/${imageId}/preview`)
    assert.equal(preview.status, 200)
    assert.equal(preview.body.data?.url?.includes('X-Amz-Signature='), true)
    assert.equal(preview.body.data?.url?.includes('inline'), true)
    const sheetPreview = await send(baseUrl, employee, `/api/v1/documents/${sheetId}/preview`)
    assert.equal(sheetPreview.status, 400)
    const download = await send(baseUrl, employee, `/api/v1/documents/${sheetId}/download`)
    assert.equal(download.status, 200)
    assert.equal(download.body.data?.url?.includes('attachment'), true)
    assert.equal(download.body.data?.url?.includes('prices.xlsx'), true)
    const employeeDelete = await send(baseUrl, employee, `/api/v1/documents/${imageId}`, { method: 'DELETE' })
    assert.equal(employeeDelete.status, 403)
    assert.equal(await DocumentModel.countDocuments({ _id: imageId }), 1)
    storage.failDelete = true
    const failedDelete = await send(baseUrl, admin, `/api/v1/documents/${imageId}`, { method: 'DELETE' })
    assert.equal(failedDelete.status, 503)
    assert.equal(await DocumentModel.countDocuments({ _id: imageId }), 1)
    storage.failDelete = false
    const removed = await send(baseUrl, admin, `/api/v1/documents/${imageId}`, { method: 'DELETE' })
    assert.equal(removed.status, 200)
    const removedAgain = await send(baseUrl, admin, `/api/v1/documents/${imageId}`, { method: 'DELETE' })
    assert.equal(removedAgain.status, 404)
    const pngBytes = png
    const pngAuth = await authorize(admin, {
      fileName: 'mark.png',
      mimeType: 'image/png',
      fileSize: pngBytes.length,
      documentType: 'brochure',
    })
    place(pngAuth, pngBytes, 'image/png')
    const pngDoc = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId: pngAuth.body.data?.uploadId },
    })
    assert.equal(pngDoc.status, 201)
    const employeeSheet = await authorize(employee, {
      fileName: 'legacy.xls',
      mimeType: 'application/vnd.ms-excel',
      fileSize: xls.length,
      documentType: 'price_list',
    })
    assert.equal(employeeSheet.status, 403)
    const xlsAuth = await authorize(admin, {
      fileName: 'legacy.xls',
      mimeType: 'application/vnd.ms-excel',
      fileSize: xls.length,
      documentType: 'price_list',
    })
    place(xlsAuth, xls, 'application/vnd.ms-excel')
    const xlsDoc = await send(baseUrl, admin, `/api/v1/vendors/${vendorId}/documents/confirm`, {
      method: 'POST',
      body: { uploadId: xlsAuth.body.data?.uploadId },
    })
    assert.equal(xlsDoc.status, 201)
  })

  it('reports storage failures and missing configuration without revealing secrets', async () => {
    const admin = await login(baseUrl, 'docs-admin@example.com', adminPassword)
    storage.failPost = true
    const failed = await authorize(admin, {
      fileName: 'catalog.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf.length,
      documentType: 'catalog',
    })
    storage.failPost = false
    assert.equal(failed.status, 503)
    assert.equal(failed.body.message, 'Document storage is unavailable.')
    assert.equal(failed.raw.includes('super-secret-value'), false)
    useObjectStorage('disabled')
    const unconfigured = await authorize(admin, {
      fileName: 'catalog.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf.length,
      documentType: 'catalog',
    })
    useObjectStorage(storage)
    assert.equal(unconfigured.status, 503)
    assert.equal(unconfigured.body.message, 'Document storage is not configured.')
    const redacted = redactSensitive(
      'AWS_SECRET_ACCESS_KEY=super-secret-value AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE https://bucket.example/file?X-Amz-Signature=abcdef',
    )
    assert.equal(redacted.includes('super-secret-value'), false)
    assert.equal(redacted.includes('AKIAIOSFODNN7EXAMPLE'), false)
    assert.equal(redacted.includes('abcdef'), false)
    assert.equal(contentDisposition('attachment', 'Prices (final).xlsx').includes('attachment'), true)
  })

  it('rejects an inactive employee who still holds an access cookie', async () => {
    const jar = await login(baseUrl, 'docs-second@example.com', employeePassword)
    await User.updateOne({ email: 'docs-second@example.com' }, { isActive: false })
    const response = await send(baseUrl, jar, `/api/v1/vendors/${vendorId}/documents`)
    await User.updateOne({ email: 'docs-second@example.com' }, { isActive: true })
    assert.equal(response.status, 401)
  })

  it('rate-limits upload authorization requests', async () => {
    const admin = await login(baseUrl, 'docs-admin@example.com', adminPassword)
    let limited = 0

    for (let attempt = 0; attempt < 31; attempt += 1) {
      const response = await authorize(admin, {
        fileName: 'catalog.pdf',
        mimeType: 'application/pdf',
        fileSize: pdf.length,
        documentType: 'catalog',
      })
      if (response.status === 429) limited = response.status
    }

    assert.equal(limited, 429)
  })

})
