import { Router } from 'express'
import { ConsentGrantController } from '../controllers/consent-grant.controller.js'
import { isAuthenticated, authorizeRole } from '../middleware/auth.middleware.js'

const router: ReturnType<typeof Router> = Router()

// Toutes les routes de gestion du consentement nécessitent d'être connecté
router.use(isAuthenticated)

router.post('/', authorizeRole(['OWNER']), ConsentGrantController.create)
router.get('/', ConsentGrantController.list)
router.delete('/:id', authorizeRole(['OWNER']), ConsentGrantController.revoke)

export default router
