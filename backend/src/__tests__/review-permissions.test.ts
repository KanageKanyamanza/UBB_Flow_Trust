// Tests ajoutés à la revue (orchestrateur) : cas non couverts par les tests de l'agent.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'

vi.mock('../config/prisma.js', () => ({
  default: {
    user: { findUnique: vi.fn() },
    budget: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
  },
}))

vi.mock('../services/consent-grant.service.js', () => ({
  ConsentGrantService: { createConsentGrant: vi.fn(), listConsentGrants: vi.fn(), revokeConsentGrant: vi.fn() },
}))

import prisma from '../config/prisma.js'
import { ConsentGrantService } from '../services/consent-grant.service.js'
import consentGrantRouter from '../routes/consent-grant.routes.js'
import accountRouter from '../routes/account.routes.js'
import recurringRuleRouter from '../routes/recurring-rule.routes.js'
import budgetRouter from '../routes/budget.routes.js'
import { makeApp } from './helpers.js'

const mocked = vi.mocked(prisma, true)
const consentApp = makeApp('/consent-grants', consentGrantRouter)
const accountApp = makeApp('/accounts', accountRouter)
const recurringApp = makeApp('/recurring-rules', recurringRuleRouter)
const budgetApp = makeApp('/budgets', budgetRouter)

function as(role: string, accountId: string | null = null) {
  mocked.user.findUnique.mockResolvedValue({ id: 'u9', email: 'r@t.io', orgId: 'org9', role, accountId } as never)
  return `Bearer ${jwt.sign({ userId: 'u9', email: 'r@t.io' }, process.env.JWT_SECRET!, { expiresIn: '5m' })}`
}

beforeEach(() => vi.clearAllMocks())

describe('revue — droits', () => {
  it('FINANCE ne peut ni créer ni révoquer un accès partenaire', async () => {
    const auth = as('FINANCE')
    expect((await request(consentApp).post('/consent-grants').set('Authorization', auth).send({})).status).toBe(403)
    expect((await request(consentApp).delete('/consent-grants/x').set('Authorization', as('FINANCE'))).status).toBe(403)
    expect(ConsentGrantService.createConsentGrant).not.toHaveBeenCalled()
    expect(ConsentGrantService.revokeConsentGrant).not.toHaveBeenCalled()
  })

  it('un membre peut toujours lister les accès partenaires', async () => {
    vi.mocked(ConsentGrantService.listConsentGrants).mockResolvedValue([] as never)
    expect((await request(consentApp).get('/consent-grants').set('Authorization', as('AUDITOR'))).status).toBe(200)
  })

  it.each(['OPS', 'AGENT', 'ADVISOR', 'AUDITOR', 'PARTNER_READONLY'])('%s ne peut pas supprimer un compte', async (role) => {
    expect((await request(accountApp).delete('/accounts/a1').set('Authorization', as(role))).status).toBe(403)
  })

  it('ADVISOR ne peut pas supprimer une règle récurrente', async () => {
    expect((await request(recurringApp).delete('/recurring-rules/r1').set('Authorization', as('ADVISOR'))).status).toBe(403)
  })

  it('budget global : un 2e enregistrement met à jour au lieu de planter', async () => {
    mocked.budget.findFirst.mockResolvedValueOnce(null as never).mockResolvedValueOnce({ id: 'b1' } as never)
    mocked.budget.create.mockResolvedValue({ id: 'b1' } as never)
    mocked.budget.update.mockResolvedValue({ id: 'b1' } as never)
    const r1 = await request(budgetApp).post('/budgets').set('Authorization', as('OWNER')).send({ category: 'PAYROLL', amount: 100 })
    const r2 = await request(budgetApp).post('/budgets').set('Authorization', as('OWNER')).send({ category: 'PAYROLL', amount: 200 })
    expect([r1.status, r2.status]).toEqual([200, 200])
    expect(mocked.budget.findFirst).toHaveBeenLastCalledWith({ where: expect.objectContaining({ accountId: null, category: 'PAYROLL' }) })
    expect(mocked.budget.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'b1' }, data: { amount: 200 } }))
  })

  it('budget : montant négatif refusé', async () => {
    const r = await request(budgetApp).post('/budgets').set('Authorization', as('OWNER')).send({ category: 'PAYROLL', amount: -5 })
    expect(r.status).toBe(400)
  })
})
