import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requirePermission } from '../../middleware/authorize.js'
import { AppError } from '../../utils/AppError.js'
import {
  createCategory,
  listCategories,
  renameCategory,
  updateCategoryStatus,
} from './category.service.js'

export const categoriesRouter = Router()

categoriesRouter.use(authenticate)

categoriesRouter.get('/', requirePermission('categories.read'), async (req, res) => {
  if (!req.authUser) {
    throw new AppError('Authentication required', 401)
  }

  const { status, search, counts } = req.query
  const data = await listCategories({ status, search, counts }, req.authUser.role)
  res.json({ success: true, data })
})

categoriesRouter.post('/', requirePermission('categories.manage'), async (req, res) => {
  const data = await createCategory(req.body)
  res.status(201).json({ success: true, message: 'Category created', data })
})

categoriesRouter.patch('/:id/status', requirePermission('categories.manage'), async (req, res) => {
  const data = await updateCategoryStatus(String(req.params.id), req.body)
  res.json({ success: true, message: 'Category updated', data })
})

categoriesRouter.patch('/:id', requirePermission('categories.manage'), async (req, res) => {
  const data = await renameCategory(String(req.params.id), req.body)
  res.json({ success: true, message: 'Category updated', data })
})
