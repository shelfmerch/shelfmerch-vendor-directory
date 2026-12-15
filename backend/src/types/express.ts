import type { EmployeeProfile } from '../modules/auth/auth.types.js'

declare global {
  // Express publishes Request augmentation through this namespace.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: EmployeeProfile
    }
  }
}

export {}
