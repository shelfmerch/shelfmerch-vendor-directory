import type { RequestHandler } from 'express'
import { roleHasPermission, type Permission } from '../modules/auth/permissions.js'
import { AppError } from '../utils/AppError.js'
import type { UserRole } from '../modules/users/user.model.js'

const requireAuthenticated: RequestHandler = (req, _res, next) => {
  if (!req.authUser) {
    next(new AppError('Authentication required', 401))
    return
  }

  next()
}

export const requireRole = (...roles: UserRole[]): RequestHandler => {
  return (req, res, next) => {
    requireAuthenticated(req, res, (error) => {
      if (error) {
        next(error)
        return
      }

      if (!req.authUser || !roles.includes(req.authUser.role)) {
        next(new AppError('You do not have permission to do that', 403))
        return
      }

      next()
    })
  }
}

export const requirePermission = (permission: Permission): RequestHandler => {
  return (req, res, next) => {
    requireAuthenticated(req, res, (error) => {
      if (error) {
        next(error)
        return
      }

      if (!req.authUser || !roleHasPermission(req.authUser.role, permission)) {
        next(new AppError('You do not have permission to do that', 403))
        return
      }

      next()
    })
  }
}
