import { developmentDatabaseName, readDatabaseName } from '../../config/mongo-uri.js'
import { normalizeCategoryName } from '../../utils/normalize.js'
import { Category } from './category.model.js'

export const developmentCategories = [
  'Apparel',
  'Aprons',
  'Corporate Gifts',
  'Printing',
  'Bags',
  'Handmade Choclates & Foods',
  'Caps',
  'Metal Sheets',
  'Mugs',
  'Totebags',
  'DTF Film & Sublimation',
  'Machinery',
  'Beauty Products',
  'Packaging',
  'Toys',
  'Socks',
  'T-Shirts',
  'Employee Kits',
  'Hoodies',
  'Backpacks',
] as const

export const assertDevelopmentSeedTarget = (nodeEnv: string, uri: string | undefined): void => {
  if (nodeEnv === 'production') {
    throw new Error('Refusing to seed a production database')
  }

  if (!uri) {
    throw new Error('MONGODB_URI is required to seed categories')
  }

  if (readDatabaseName(uri) !== developmentDatabaseName) {
    throw new Error('Category seed only runs against shelfmerch_vendors_dev')
  }
}

export const categorySeedOperation = (name: string) => {
  const displayName = name.trim().replace(/\s+/g, ' ')
  const normalizedName = normalizeCategoryName(displayName)

  return {
    filter: { normalizedName },
    update: {
      $setOnInsert: {
        name: displayName,
        normalizedName,
        isActive: true,
      },
    },
    options: { upsert: true as const },
  }
}

export const seedDevelopmentCategories = async (): Promise<number> => {
  let inserted = 0

  for (const name of developmentCategories) {
    const operation = categorySeedOperation(name)
    const result = await Category.updateOne(operation.filter, operation.update, operation.options)

    if (result.upsertedCount === 1) {
      inserted += 1
    }
  }

  return inserted
}
