import { describe, it, expect, vi, beforeEach } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'

vi.mock('../config/prisma.js', () => ({
  default: {
    user: { findUnique: vi.fn() },
    budget: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
  },
}))

import prisma from '../config/prisma.js'
import budgetRouter from '../routes/budget.routes.js'
import { BudgetService } from '../services/budget.service.js'
import { makeApp } from './helpers.js'

const mocked = vi.mocked(prisma, true)
const app = makeApp('/api/budgets', budgetRouter)

function tokenFor(role: string) {
  mocked.user.findUnique.mockResolvedValue({
    id: 'u1', email: 'u@test.com', orgId: 'org1', role, accountId: null,
  } as never)
  return jwt.sign({ userId: 'u1', email: 'u@test.com' }, process.env.JWT_SECRET!, { expiresIn: '15m' })
}

beforeEach(() => vi.clearAllMocks())

describe('BudgetService.setBudget (global / account-specific)', () => {
  it('creates then updates a global budget (accountId absent) without error', async () => {
    mocked.budget.findFirst.mockResolvedValueOnce(null as never)
    mocked.budget.create.mockResolvedValueOnce({ id: 'b1', category: 'RENT', amount: 100, accountId: null } as never)

    const created = await BudgetService.setBudget('org1', 'RENT' as any, 100)
    expect(mocked.budget.create).toHaveBeenCalledWith({
      data: { orgId: 'org1', category: 'RENT', amount: 100, period: 'MONTHLY', accountId: null },
    })
    expect(created).toMatchObject({ id: 'b1' })

    mocked.budget.findFirst.mockResolvedValueOnce({ id: 'b1', category: 'RENT', amount: 100, accountId: null } as never)
    mocked.budget.update.mockResolvedValueOnce({ id: 'b1', category: 'RENT', amount: 200, accountId: null } as never)

    const updated = await BudgetService.setBudget('org1', 'RENT' as any, 200)
    expect(mocked.budget.update).toHaveBeenCalledWith({ where: { id: 'b1' }, data: { amount: 200 } })
    expect(updated).toMatchObject({ amount: 200 })
  })

  it('creates then updates a budget with accountId', async () => {
    mocked.budget.findFirst.mockResolvedValueOnce(null as never)
    mocked.budget.create.mockResolvedValueOnce({ id: 'b2', category: 'RENT', amount: 50, accountId: 'acc1' } as never)

    await BudgetService.setBudget('org1', 'RENT' as any, 50, 'acc1')
    expect(mocked.budget.create).toHaveBeenCalledWith({
      data: { orgId: 'org1', category: 'RENT', amount: 50, period: 'MONTHLY', accountId: 'acc1' },
    })

    mocked.budget.findFirst.mockResolvedValueOnce({ id: 'b2', accountId: 'acc1' } as never)
    mocked.budget.update.mockResolvedValueOnce({ id: 'b2', amount: 75 } as never)
    await BudgetService.setBudget('org1', 'RENT' as any, 75, 'acc1')
    expect(mocked.budget.update).toHaveBeenCalledWith({ where: { id: 'b2' }, data: { amount: 75 } })
  })
})

describe('POST /api/budgets validation', () => {
  it('returns 400 for invalid category', async () => {
    const token = tokenFor('OWNER')
    const res = await request(app)
      .post('/api/budgets')
      .set('Authorization', `Bearer ${token}`)
      .send({ category: 'NOT_A_CATEGORY', amount: 100 })
    expect(res.status).toBe(400)
  })
})
