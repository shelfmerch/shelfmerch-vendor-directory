import { connectDatabase, disconnectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import {
  assertDevelopmentSeedTarget,
  seedDevelopmentCategories,
} from '../modules/categories/category.seed.js'

try {
  assertDevelopmentSeedTarget(env.NODE_ENV, env.MONGODB_URI)
  await connectDatabase()
  const inserted = await seedDevelopmentCategories()
  console.log(`Category seed complete. Newly inserted: ${inserted}`)
} catch (error) {
  const message = error instanceof Error ? error.message : 'Category seed failed'
  console.error(message)
  process.exitCode = 1
} finally {
  await disconnectDatabase()
}
