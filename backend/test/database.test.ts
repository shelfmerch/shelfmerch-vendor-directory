import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { describe, it } from 'node:test'
import { createApp } from '../src/app.js'
import {
  DatabaseConnectionError,
  establishConnection,
  isDatabaseReady,
} from '../src/config/database-connection.js'
import { parseEnv } from '../src/config/env-schema.js'
import {
  assertDevelopmentSeedTarget,
  categorySeedOperation,
  developmentCategories,
} from '../src/modules/categories/category.seed.js'

describe('environment validation', () => {
  it('accepts the development database and allows a missing URI outside production', () => {
    const configured = parseEnv({
      NODE_ENV: 'development',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/shelfmerch_vendors_dev',
    })
    const unconfigured = parseEnv({ NODE_ENV: 'development' })

    assert.equal(configured.MONGODB_URI, 'mongodb://127.0.0.1:27017/shelfmerch_vendors_dev')
    assert.equal(unconfigured.MONGODB_URI, undefined)
  })

  it('accepts a standard replica-set URI for the development database', () => {
    const env = parseEnv({
      NODE_ENV: 'development',
      MONGODB_URI:
        'mongodb://127.0.0.1:27017,127.0.0.2:27017,127.0.0.3:27017/shelfmerch_vendors_dev?tls=true',
    })

    assert.equal(
      env.MONGODB_URI,
      'mongodb://127.0.0.1:27017,127.0.0.2:27017,127.0.0.3:27017/shelfmerch_vendors_dev?tls=true',
    )
  })

  it('rejects database names outside this application', () => {
    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: 'development',
          MONGODB_URI: 'mongodb://127.0.0.1:27017/shelfmerch_staging',
        }),
      /Database name must be shelfmerch_vendors_dev/,
    )
  })

  it('requires MongoDB in production and limits tests to the test database', () => {
    assert.throws(() => parseEnv({ NODE_ENV: 'production' }), /MONGODB_URI: Required in production/)

    const testEnv = parseEnv({
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/shelfmerch_vendors_test',
    })
    assert.equal(testEnv.MONGODB_URI, 'mongodb://127.0.0.1:27017/shelfmerch_vendors_test')
  })
})

describe('database connection', () => {
  it('does not connect when MongoDB is not configured', async () => {
    let called = false

    await establishConnection(undefined, async () => {
      called = true
    })

    assert.equal(called, false)
    assert.equal(isDatabaseReady(), false)
  })

  it('removes connection strings from connection errors', async () => {
    const uri = 'mongodb://admin:secret@127.0.0.1:27017/shelfmerch_vendors_test'

    await assert.rejects(
      () =>
        establishConnection(uri, async () => {
          throw new Error(`connect ECONNREFUSED ${uri}`)
        }),
      (error: unknown) => {
        assert.ok(error instanceof DatabaseConnectionError)
        assert.equal(error.message.includes('secret'), false)
        assert.equal(error.message.includes(uri), false)
        assert.match(error.message, /\[redacted\]/)
        return true
      },
    )
  })
})

describe('readiness and health', () => {
  it('keeps health as liveness and reports the database as not ready', async () => {
    const app = createApp()
    const server = app.listen(0)
    await once(server, 'listening')
    const address = server.address() as AddressInfo

    try {
      const health = await fetch(`http://127.0.0.1:${address.port}/api/v1/health`)
      const healthBody = (await health.json()) as {
        success: boolean
        data: { status: string; service: string }
      }
      const ready = await fetch(`http://127.0.0.1:${address.port}/api/v1/ready`)
      const readyBody = (await ready.json()) as { success: boolean; message: string }

      assert.equal(health.status, 200)
      assert.equal(healthBody.success, true)
      assert.equal(healthBody.data.status, 'ok')
      assert.equal(healthBody.data.service, 'shelfmerch-vendor-directory-api')
      assert.equal(ready.status, 503)
      assert.equal(readyBody.success, false)
      assert.equal(readyBody.message, 'Database is not ready')
      assert.equal(JSON.stringify(readyBody).includes('mongodb'), false)
    } finally {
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
  })
})

describe('category seed', () => {
  it('refuses production and non-development databases', () => {
    assert.throws(
      () =>
        assertDevelopmentSeedTarget('production', 'mongodb://127.0.0.1:27017/shelfmerch_vendors'),
      /production/,
    )
    assert.throws(
      () =>
        assertDevelopmentSeedTarget(
          'development',
          'mongodb://127.0.0.1:27017/shelfmerch_vendors_test',
        ),
      /shelfmerch_vendors_dev/,
    )
  })

  it('upserts each development category once by its normalized name', () => {
    const names = developmentCategories.map(
      (name) => categorySeedOperation(name).filter.normalizedName,
    )

    assert.equal(new Set(names).size, developmentCategories.length)
    assert.equal(categorySeedOperation('Apparel').filter.normalizedName, 'apparel')
    assert.deepEqual(
      categorySeedOperation(' apparel ').filter,
      categorySeedOperation('Apparel').filter,
    )
    assert.equal(categorySeedOperation('Food & Beverage').options.upsert, true)
    assert.equal(
      categorySeedOperation('Food & Beverage').update.$setOnInsert.normalizedName,
      'food & beverage',
    )
  })
})
