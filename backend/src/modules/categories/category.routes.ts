import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requirePermission } from '../../middleware/authorize.js'
import { Category } from './category.model.js'

export const categoriesRouter = Router()

categoriesRouter.use(authenticate, requirePermission('categories.read'))

categoriesRouter.get('/', async (_req, res) => {
  const categories = await Category.find({ isActive: true }).sort({ name: 1 }).select('name isActive')

  res.json({
    success: true,
    data: categories.map((category) => ({
      id: category._id.toString(),
      name: category.name,
      isActive: category.isActive,
    })),
  })
})
