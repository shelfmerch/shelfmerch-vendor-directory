import { z } from 'zod'
import { AppError } from '../../utils/AppError.js'

const office = z.object({
  Pincode: z.string(),
  District: z.string().trim().min(1).max(100),
  State: z.string().trim().min(1).max(100),
})

export async function lookupPinCode(pin: string, request = fetch) {
  if (!/^[1-9]\d{5}$/.test(pin)) {
    throw new AppError('Enter a valid 6-digit Indian PIN code.', 400)
  }

  try {
    const response = await request(`https://api.postalpincode.in/pincode/${pin}`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) throw new Error()
    const result = z
      .object({
        Status: z.string(),
        PostOffice: z.unknown(),
      })
      .array()
      .parse(await response.json())[0]
    if (!result) throw new Error()
    if (result.Status === 'Error' && result.PostOffice === null) return null
    if (result.Status !== 'Success') throw new Error()

    const offices = office.array().min(1).parse(result.PostOffice)
    const match = offices.find((item) => item.Pincode === pin)
    if (!match) throw new Error()
    return { district: match.District, state: match.State }
  } catch {
    throw new AppError('PIN lookup unavailable. Enter city and state manually.', 503)
  }
}
