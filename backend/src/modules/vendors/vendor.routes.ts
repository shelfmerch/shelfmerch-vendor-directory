import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requirePermission } from '../../middleware/authorize.js'
import { AppError } from '../../utils/AppError.js'
import { createVendor, getVendor, listVendors, updateVendor, updateVendorStatus } from './vendor.service.js'

export const vendorsRouter = Router()

vendorsRouter.use(authenticate)

const actorId = (id: string | undefined): string => {
  if (!id) {
    throw new AppError('Authentication required', 401)
  }

  return id
}

vendorsRouter.get('/', requirePermission('vendors.read'), async (req, res) => {
  const { page, limit, status, sortBy, sortOrder } = req.query
  const result = await listVendors({ page, limit, status, sortBy, sortOrder })
  res.json({ success: true, ...result })
})

vendorsRouter.post('/', requirePermission('vendors.write'), async (req, res) => {
  const result = await createVendor(req.body, actorId(req.authUser?.id))
  res.status(201).json({ success: true, message: 'Vendor created', ...result })
})

vendorsRouter.patch('/:id/status', requirePermission('vendors.status'), async (req, res) => {
  const data = await updateVendorStatus(String(req.params.id), req.body, actorId(req.authUser?.id))
  res.json({ success: true, message: 'Vendor status updated', data })
})

vendorsRouter.get('/:id', requirePermission('vendors.read'), async (req, res) => {
  const data = await getVendor(String(req.params.id))
  res.json({ success: true, data })
})

vendorsRouter.patch('/:id', requirePermission('vendors.write'), async (req, res) => {
  const result = await updateVendor(String(req.params.id), req.body, actorId(req.authUser?.id))
  res.json({ success: true, message: 'Vendor updated', ...result })
})
