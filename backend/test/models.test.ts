import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import mongoose from 'mongoose'
import { Category } from '../src/modules/categories/category.model.js'
import { DocumentModel } from '../src/modules/documents/document.model.js'
import { User } from '../src/modules/users/user.model.js'
import { Vendor } from '../src/modules/vendors/vendor.model.js'

const userId = new mongoose.Types.ObjectId()
const categoryId = new mongoose.Types.ObjectId()

const validVendor = {
  companyName: 'Acme Gifts',
  mobileNumber: '+1 415 555 2671',
  country: 'United States',
  categoryIds: [categoryId],
  createdBy: userId,
  updatedBy: userId,
}

const validationError = async (
  document: mongoose.Document,
): Promise<mongoose.Error.ValidationError> => {
  try {
    await document.validate()
  } catch (error) {
    assert.ok(error instanceof mongoose.Error.ValidationError)
    return error
  }

  assert.fail('Expected validation to fail')
}

const indexKeys = (schema: mongoose.Schema): string[] =>
  schema.indexes().map(([fields]) => Object.keys(fields).sort().join(','))

describe('Vendor model', () => {
  it('requires company name, a category, and audit users', async () => {
    const error = await validationError(new Vendor({}))

    assert.ok(error.errors.companyName)
    assert.equal(error.errors.mobileNumber, undefined)
    assert.equal(error.errors.country, undefined)
    assert.ok(error.errors.categoryIds)
    assert.ok(error.errors.createdBy)
    assert.ok(error.errors.updatedBy)
  })

  it('keeps several legacy phone numbers in the original text', async () => {
    const mobileNumber = '0091-9876543210 / +44 20 7946 0958'
    const vendor = new Vendor({ ...validVendor, mobileNumber, country: undefined })

    await vendor.validate()

    assert.equal(vendor.mobileNumber, mobileNumber)
    assert.equal(vendor.country, undefined)
  })

  it('accepts optional contact details and defaults status to active', async () => {
    const vendor = new Vendor(validVendor)

    await vendor.validate()

    assert.equal(vendor.contactPerson, undefined)
    assert.equal(vendor.whatsappNumber, undefined)
    assert.equal(vendor.email, undefined)
    assert.equal(vendor.state, undefined)
    assert.equal(vendor.city, undefined)
    assert.equal(vendor.address, undefined)
    assert.equal(vendor.moq, undefined)
    assert.equal(vendor.status, 'active')
    assert.equal(vendor.schema.path('createdAt')?.instance, 'Date')
    assert.equal(vendor.schema.path('updatedAt')?.instance, 'Date')
  })

  it('rejects an unknown status', async () => {
    const error = await validationError(new Vendor({ ...validVendor, status: 'archived' }))

    assert.ok(error.errors.status)
  })

  it('accepts multiple categories', async () => {
    const vendor = new Vendor({
      ...validVendor,
      categoryIds: [categoryId, new mongoose.Types.ObjectId()],
    })

    await vendor.validate()

    assert.equal(vendor.categoryIds.length, 2)
  })

  it('keeps MOQ as text and trims it', async () => {
    const vendor = new Vendor({ ...validVendor, moq: '  100 pieces  ' })

    await vendor.validate()

    assert.equal(typeof vendor.moq, 'string')
    assert.equal(vendor.moq, '100 pieces')
    assert.equal(Vendor.schema.path('moq').instance, 'String')
  })

  it('accepts international phone numbers and normalizes an optional email', async () => {
    const vendor = new Vendor({
      ...validVendor,
      mobileNumber: '+44 20 7946 0958',
      whatsappNumber: '+91 98765 43210',
      email: ' Buyer@Example.com ',
      companyName: '  Northwind  ',
    })

    await vendor.validate()

    assert.equal(vendor.companyName, 'Northwind')
    assert.equal(vendor.email, 'buyer@example.com')
    assert.equal(vendor.whatsappNumber, '+91 98765 43210')
  })

  it('does not make company name, mobile number, or email unique', () => {
    assert.notEqual(Vendor.schema.path('companyName').options.unique, true)
    assert.notEqual(Vendor.schema.path('mobileNumber').options.unique, true)
    assert.notEqual(Vendor.schema.path('email').options.unique, true)
  })

  it('indexes the vendor search fields once', () => {
    const keys = indexKeys(Vendor.schema)

    for (const field of [
      'companyName',
      'categoryIds',
      'country',
      'city',
      'status',
      'mobileNumber',
    ]) {
      assert.equal(keys.filter((key) => key === field).length, 1, `${field} should have one index`)
    }

    const companyIndex = Vendor.schema.indexes().find(([fields]) => fields.companyName === 1)
    assert.ok(companyIndex)
    assert.notEqual(companyIndex[1]?.unique, true)
  })
})

describe('User model', () => {
  it('normalizes email and excludes the password hash', async () => {
    const user = new User({
      name: ' Ada Lovelace ',
      email: ' Ada@Example.com ',
      passwordHash: 'hashed-password',
      role: 'employee',
    })

    await user.validate()

    assert.equal(user.name, 'Ada Lovelace')
    assert.equal(user.email, 'ada@example.com')
    assert.equal(user.isActive, true)
    assert.equal(User.schema.path('passwordHash').options.select, false)
    assert.equal(User.schema.path('password'), undefined)

    const serialized = user.toJSON()
    assert.equal(Object.hasOwn(serialized, 'passwordHash'), false)
  })

  it('rejects an unknown role', async () => {
    const error = await validationError(
      new User({
        name: 'Ada',
        email: 'ada@example.com',
        passwordHash: 'hashed-password',
        role: 'vendor',
      }),
    )

    assert.ok(error.errors.role)
  })

  it('uses one unique email index', () => {
    const emailIndexes = User.schema.indexes().filter(([fields]) => fields.email === 1)

    assert.equal(emailIndexes.length, 1)
    assert.equal(emailIndexes[0]?.[1]?.unique, true)
  })
})

describe('Category model', () => {
  it('normalizes names without regard to case or surrounding space', async () => {
    const category = new Category({ name: '  Food   & Beverage ' })
    const duplicate = new Category({ name: 'food & beverage' })

    await category.validate()
    await duplicate.validate()

    assert.equal(category.normalizedName, 'food & beverage')
    assert.equal(duplicate.normalizedName, category.normalizedName)
    assert.equal(category.isActive, true)
  })

  it('uses one unique index on the normalized name', () => {
    const normalizedIndexes = Category.schema
      .indexes()
      .filter(([fields]) => fields.normalizedName === 1)

    assert.equal(normalizedIndexes.length, 1)
    assert.equal(normalizedIndexes[0]?.[1]?.unique, true)
    assert.equal(indexKeys(Category.schema).includes('name'), false)
  })
})

describe('Document model', () => {
  const validDocument = {
    vendorId: new mongoose.Types.ObjectId(),
    fileName: 'catalog.pdf',
    documentType: 'catalog',
    mimeType: 'application/pdf',
    fileSize: 2048,
    s3Key: 'vendors/acme/catalog.pdf',
    uploadedBy: userId,
  }

  it('requires document metadata and rejects invalid values', async () => {
    const missing = await validationError(new DocumentModel({}))
    assert.ok(missing.errors.vendorId)
    assert.ok(missing.errors.fileName)
    assert.ok(missing.errors.documentType)
    assert.ok(missing.errors.mimeType)
    assert.ok(missing.errors.fileSize)
    assert.ok(missing.errors.s3Key)
    assert.ok(missing.errors.uploadedBy)

    const invalidType = await validationError(
      new DocumentModel({ ...validDocument, documentType: 'invoice' }),
    )
    assert.ok(invalidType.errors.documentType)

    const invalidSize = await validationError(new DocumentModel({ ...validDocument, fileSize: -1 }))
    assert.ok(invalidSize.errors.fileSize)

    const fractionalSize = await validationError(
      new DocumentModel({ ...validDocument, fileSize: 1.5 }),
    )
    assert.ok(fractionalSize.errors.fileSize)
  })

  it('stores metadata only', async () => {
    const document = new DocumentModel(validDocument)

    await document.validate()

    assert.equal(document.schema.path('url'), undefined)
    assert.equal(document.schema.path('publicUrl'), undefined)
    assert.equal(document.schema.path('data'), undefined)
    assert.equal(document.schema.path('file'), undefined)
    assert.equal(document.schema.path('createdAt')?.instance, 'Date')
    assert.equal(document.schema.path('updatedAt'), undefined)
  })

  it('indexes vendor documents and keeps S3 keys unique', () => {
    const vendorIndexes = DocumentModel.schema.indexes().filter(([fields]) => fields.vendorId === 1)
    const keyIndexes = DocumentModel.schema.indexes().filter(([fields]) => fields.s3Key === 1)

    assert.equal(vendorIndexes.length, 1)
    assert.equal(keyIndexes.length, 1)
    assert.equal(keyIndexes[0]?.[1]?.unique, true)
  })
})
