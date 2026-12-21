import { lookupPinCode } from './pincode.js'
import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requirePermission } from '../../middleware/authorize.js'
import { AppError } from '../../utils/AppError.js'
import {
  createVendor,
  getVendor,
  getVendorFilterOptions,
  listVendors,
  revealBankDetails,
  updateVendor,
  updateVendorStatus,
} from './vendor.service.js'

export const vendorsRouter = Router()

vendorsRouter.use(authenticate)

const actorId = (id: string | undefined): string => {
  if (!id) {
    throw new AppError('Authentication required', 401)
  }

  return id
}

vendorsRouter.get('/', requirePermission('vendors.read'), async (req, res) => {
  const { page, limit, status, sortBy, sortOrder, search, categoryId, country, state, city } = req.query
  const result = await listVendors({
    page,
    limit,
    status,
    sortBy,
    sortOrder,
    search,
    categoryId,
    country,
    state,
    city,
  })
  res.json({ success: true, ...result })
})

vendorsRouter.get('/filter-options', requirePermission('vendors.read'), async (req, res) => {
  const { status, categoryId, country, state } = req.query
  const data = await getVendorFilterOptions({ status, categoryId, country, state })
  res.json({ success: true, data })
})

vendorsRouter.get('/pincode/:pin', requirePermission('vendors.write'), async (req, res) => {
  const data = await lookupPinCode(String(req.params.pin))
  res.json({ success: true, data })
})

vendorsRouter.post('/', requirePermission('vendors.write'), async (req, res) => {
  const result = await createVendor(req.body, {
    id: actorId(req.authUser?.id),
    role: req.authUser?.role ?? 'employee',
  })
  res.status(201).json({ success: true, message: 'Vendor created', ...result })
})

vendorsRouter.patch('/:id/status', requirePermission('vendors.status'), async (req, res) => {
  const data = await updateVendorStatus(String(req.params.id), req.body, actorId(req.authUser?.id))
  res.json({ success: true, message: 'Vendor status updated', data })
})

vendorsRouter.get('/:id/bank-details', requirePermission('vendors.bank.read'), async (req, res) => {
  const data = await revealBankDetails(String(req.params.id))
  res.set('Cache-Control', 'no-store')
  res.json({ success: true, data })
})

vendorsRouter.get('/:id', requirePermission('vendors.read'), async (req, res) => {
  const data = await getVendor(String(req.params.id))
  res.json({ success: true, data })
})

vendorsRouter.patch('/:id', requirePermission('vendors.write'), async (req, res) => {
  const result = await updateVendor(String(req.params.id), req.body, {
    id: actorId(req.authUser?.id),
    role: req.authUser?.role ?? 'employee',
  })
  res.json({ success: true, message: 'Vendor updated', ...result })
})
