import { Router } from 'express'
import { isDatabaseReady } from '../../config/database-connection.js'

export const readyRouter = Router()

readyRouter.get('/', (_req, res) => {
  if (!isDatabaseReady()) {
    res.status(503).json({
      success: false,
      message: 'Database is not ready',
    })
    return
  }

  res.status(200).json({
    success: true,
    data: {
      status: 'ready',
    },
  })
})
