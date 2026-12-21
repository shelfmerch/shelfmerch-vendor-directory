import assert from 'node:assert/strict'
import { it } from 'node:test'
import { lookupPinCode } from '../src/modules/vendors/pincode.js'
import { updateVendorSchema } from '../src/modules/vendors/vendor.validation.js'

it('looks up only the PIN and returns editable district and state suggestions', async () => {
  const location = await lookupPinCode('500081', async (url) => {
    assert.equal(url, 'https://api.postalpincode.in/pincode/500081')
    return Response.json([
      {
        Status: 'Success',
        PostOffice: [{ Pincode: '500081', District: 'Hyderabad', State: 'Telangana' }],
      },
    ])
  })
  assert.deepEqual(location, { district: 'Hyderabad', state: 'Telangana' })
})

it('rejects malformed PINs before lookup and on save', async () => {
  for (const pinCode of ['012345', '12345', '1234567', '50008A']) {
    await assert.rejects(
      lookupPinCode(pinCode, async () => Response.error()),
      { statusCode: 400 },
    )
    assert.equal(updateVendorSchema.safeParse({ pinCode }).success, false)
  }
})

it('distinguishes an unknown PIN from unavailable or malformed responses', async () => {
  const missing = async () => Response.json([{ Status: 'Error', PostOffice: null }])
  assert.equal(await lookupPinCode('999999', missing), null)
  for (const response of [Response.error(), Response.json([])]) {
    await assert.rejects(
      lookupPinCode('500081', async () => response),
      { statusCode: 503 },
    )
  }
})
