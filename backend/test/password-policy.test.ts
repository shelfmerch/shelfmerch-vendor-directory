import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  maxPasswordLength,
  minPasswordLength,
  newPasswordSchema,
  passwordPolicyMessage,
} from '../src/modules/auth/password-policy.js'
import { adminProvisionSchema, resetPasswordSchema } from '../src/modules/auth/auth.schemas.js'

describe('password policy', () => {
  it('requires at least six characters and allows longer mixed passwords', () => {
    assert.equal(minPasswordLength, 6)
    assert.equal(maxPasswordLength, 200)
    assert.equal(passwordPolicyMessage, 'Use at least 6 characters.')
    assert.equal(newPasswordSchema.safeParse('12345').success, false)
    assert.equal(newPasswordSchema.safeParse('123456').success, true)
    assert.equal(newPasswordSchema.safeParse('aB3!xy').success, true)
    assert.equal(newPasswordSchema.safeParse('longer-password-with-symbols!@#').success, true)
  })

  it('applies the same rule to reset and administrator provisioning schemas', () => {
    assert.equal(
      resetPasswordSchema.safeParse({
        token: 'x'.repeat(20),
        password: '12345',
      }).success,
      false,
    )
    assert.equal(
      resetPasswordSchema.safeParse({
        token: 'x'.repeat(20),
        password: '123456',
      }).success,
      true,
    )
    assert.equal(
      adminProvisionSchema.safeParse({
        name: 'Ada',
        email: 'ada@example.com',
        password: '12345',
      }).success,
      false,
    )
    assert.equal(
      adminProvisionSchema.safeParse({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'pass#1',
      }).success,
      true,
    )
  })
})
