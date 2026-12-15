import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requirePermission } from '../../middleware/authorize.js'
import {
  invitationDeliveryResponse,
  inviteEmployee,
  listDirectory,
  resendInvitation,
  revokeInvitation,
  updateEmployee,
  updateEmployeeStatus,
} from './employees.service.js'

export const usersRouter = Router()

usersRouter.use(authenticate, requirePermission('users.manage'))

usersRouter.get('/', async (req, res) => {
  const data = await listDirectory(req.query)
  res.json({ success: true, data })
})

usersRouter.post('/invite', async (req, res) => {
  const result = await inviteEmployee(req.body, req.authUser?.id ?? '')
  const response = invitationDeliveryResponse(result)
  res.status(response.status).json(response.body)
})

usersRouter.post('/invitations/:id/resend', async (req, res) => {
  const result = await resendInvitation(String(req.params.id))
  const response = invitationDeliveryResponse(result)
  res.status(response.status === 201 ? 200 : response.status).json(response.body)
})

usersRouter.post('/invitations/:id/revoke', async (req, res) => {
  const data = await revokeInvitation(String(req.params.id))
  res.json({ success: true, message: 'Invitation revoked', data })
})

usersRouter.patch('/:id/status', async (req, res) => {
  const data = await updateEmployeeStatus(String(req.params.id), req.body, req.authUser?.id ?? '')
  res.json({ success: true, message: 'Employee updated', data })
})

usersRouter.patch('/:id', async (req, res) => {
  const data = await updateEmployee(String(req.params.id), req.body, req.authUser?.id ?? '')
  res.json({ success: true, message: 'Employee updated', data })
})
