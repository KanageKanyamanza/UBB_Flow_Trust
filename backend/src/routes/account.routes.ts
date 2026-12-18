import { Router } from 'express'
import { AccountController } from '../controllers/account.controller.js'
import { isAuthenticated, authorizeRole } from '../middleware/auth.middleware.js'
import { ACCOUNT_WRITERS } from '../config/permissions.js'

const router: ReturnType<typeof Router> = Router()

// All account routes require authentication
router.use(isAuthenticated)

router.post('/', authorizeRole(ACCOUNT_WRITERS), AccountController.create)
router.get('/', AccountController.list)
router.get('/:id', AccountController.getOne)
router.patch('/:id', authorizeRole(ACCOUNT_WRITERS), AccountController.update)
router.delete('/:id', authorizeRole(ACCOUNT_WRITERS), AccountController.delete)

export default router
