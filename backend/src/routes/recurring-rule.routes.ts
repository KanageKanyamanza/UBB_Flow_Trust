import { Router } from 'express'
import { RecurringRuleController } from '../controllers/recurring-rule.controller.js'
import { isAuthenticated, authorizeRole } from '../middleware/auth.middleware.js'
import { FINANCE_WRITERS } from '../config/permissions.js'

const router: ReturnType<typeof Router> = Router()

router.use(isAuthenticated)

router.get('/', RecurringRuleController.list)
router.post('/', authorizeRole(FINANCE_WRITERS), RecurringRuleController.create)
router.get('/:id', RecurringRuleController.getOne)
router.put('/:id', authorizeRole(FINANCE_WRITERS), RecurringRuleController.update)
router.delete('/:id', authorizeRole(FINANCE_WRITERS), RecurringRuleController.delete)

export default router
