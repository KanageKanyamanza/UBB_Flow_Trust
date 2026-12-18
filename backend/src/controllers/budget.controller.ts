import type { Response } from 'express'
import { TxnCategory } from '@prisma/client'
import type { AuthRequest } from '../middleware/auth.middleware.js'
import { BudgetService } from '../services/budget.service.js'

const VALID_CATEGORIES = new Set<string>(Object.values(TxnCategory))

export class BudgetController {
  static async getBudgets(req: AuthRequest, res: Response) {
    try {
      const orgId = req.user!.orgId
      const accountId = req.user!.accountId || (req.query.accountId as string) || undefined
      const budgets = await BudgetService.getBudgets(orgId, accountId)
      res.json(budgets)
    } catch (error: any) {
      res.status(500).json({ error: error.message })
    }
  }

  static async setBudget(req: AuthRequest, res: Response) {
    try {
      const orgId = req.user!.orgId
      const { category, amount, accountId: bodyAccountId } = req.body

      if (!VALID_CATEGORIES.has(category)) {
        return res.status(400).json({ error: 'Invalid category' })
      }
      const numericAmount = Number(amount)
      if (!Number.isFinite(numericAmount) || numericAmount < 0) {
        return res.status(400).json({ error: 'Invalid amount' })
      }

      const accountId = req.user!.accountId || bodyAccountId || null
      const budget = await BudgetService.setBudget(orgId, category, numericAmount, accountId)
      res.json(budget)
    } catch (error: any) {
      res.status(500).json({ error: error.message })
    }
  }

  static async getComparison(req: AuthRequest, res: Response) {
    try {
      const orgId = req.user!.orgId
      const { month, year, accountId: queryAccountId } = req.query
      
      const m = month ? parseInt(month as string) : undefined
      const y = year ? parseInt(year as string) : undefined
      const accountId = req.user!.accountId || (queryAccountId as string) || undefined

      const comparison = await BudgetService.getBudgetVsActual(orgId, m, y, accountId)
      res.json(comparison)
    } catch (error: any) {
      res.status(500).json({ error: error.message })
    }
  }
}
