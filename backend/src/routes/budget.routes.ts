import { Router } from 'express'
import { BudgetController } from '../controllers/budget.controller.js'
import { isAuthenticated, authorizeRole } from '../middleware/auth.middleware.js'
import { FINANCE_WRITERS } from '../config/permissions.js'

const router: ReturnType<typeof Router> = Router()

router.use(isAuthenticated)

router.get('/', BudgetController.getBudgets)
router.post('/', authorizeRole(FINANCE_WRITERS), BudgetController.setBudget)
router.get('/comparison', BudgetController.getComparison)

export default router
