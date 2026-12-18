import { describe, it, expect, vi, beforeEach } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'

vi.mock('../config/prisma.js', () => ({
  default: {
    user: { findUnique: vi.fn() },
    publicProfile: { findUnique: vi.fn(), upsert: vi.fn() },
  },
}))

vi.mock('../services/consent-grant.service.js', () => ({
  ConsentGrantService: {
    createConsentGrant: vi.fn(),
    listConsentGrants: vi.fn(),
    revokeConsentGrant: vi.fn(),
  },
}))

vi.mock('../services/transaction.service.js', () => ({
  TransactionService: {
    listByOrg: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
  },
}))

import prisma from '../config/prisma.js'
import { ConsentGrantService } from '../services/consent-grant.service.js'
import { TransactionService } from '../services/transaction.service.js'
import consentGrantRouter from '../routes/consent-grant.routes.js'
import publicProfileRouter from '../routes/public-profile.routes.js'
import accountRouter from '../routes/account.routes.js'
import transactionRouter from '../routes/transaction.routes.js'
import budgetRouter from '../routes/budget.routes.js'
import recurringRuleRouter from '../routes/recurring-rule.routes.js'
import { makeApp } from './helpers.js'

const mocked = vi.mocked(prisma, true)
const mockedConsent = vi.mocked(ConsentGrantService, true)
const mockedTx = vi.mocked(TransactionService, true)

const consentApp = makeApp('/api/consent-grants', consentGrantRouter)
const publicApp = makeApp('/api/public', publicProfileRouter)
const accountApp = makeApp('/api/accounts', accountRouter)
const txApp = makeApp('/api/transactions', transactionRouter)
const budgetApp = makeApp('/api/budgets', budgetRouter)
const recurringApp = makeApp('/api/recurring-rules', recurringRuleRouter)

function tokenFor(user: { id: string; email: string; orgId: string; role: string; accountId?: string | null }) {
  mocked.user.findUnique.mockResolvedValue(user as never)
  return jwt.sign({ userId: user.id, email: user.email }, process.env.JWT_SECRET!, { expiresIn: '15m' })
}

const baseUser = { id: 'u1', email: 'u@test.com', orgId: 'org1', accountId: null as string | null }

beforeEach(() => vi.clearAllMocks())

describe('consent grants & public profile access (OWNER only)', () => {
  const forbiddenRoles = ['AGENT', 'AUDITOR', 'PARTNER_READONLY'] as const

  for (const role of forbiddenRoles) {
    it(`rejects POST /api/consent-grants for ${role}`, async () => {
      const token = tokenFor({ ...baseUser, role })
      const res = await request(consentApp)
        .post('/api/consent-grants')
        .set('Authorization', `Bearer ${token}`)
        .send({ partnerName: 'P', purpose: 'x', scope: ['profile:read'], expiresAt: '2030-01-01' })
      expect(res.status).toBe(403)
    })

    it(`rejects DELETE /api/consent-grants/:id for ${role}`, async () => {
      const token = tokenFor({ ...baseUser, role })
      const res = await request(consentApp)
        .delete('/api/consent-grants/grant-1')
        .set('Authorization', `Bearer ${token}`)
      expect(res.status).toBe(403)
    })

    it(`rejects POST /api/public/setup for ${role}`, async () => {
      const token = tokenFor({ ...baseUser, role })
      const res = await request(publicApp)
        .post('/api/public/setup')
        .set('Authorization', `Bearer ${token}`)
        .send({ slug: 'my-org', isActive: true })
      expect(res.status).toBe(403)
    })
  }

  it('allows OWNER to create a consent grant', async () => {
    const token = tokenFor({ ...baseUser, role: 'OWNER' })
    mockedConsent.createConsentGrant.mockResolvedValue({ id: 'g1', token: 't' } as never)
    const res = await request(consentApp)
      .post('/api/consent-grants')
      .set('Authorization', `Bearer ${token}`)
      .send({ partnerName: 'P', purpose: 'x', scope: ['profile:read'], expiresAt: '2030-01-01' })
    expect(res.status).toBe(201)
  })

  it('allows OWNER to revoke a consent grant', async () => {
    const token = tokenFor({ ...baseUser, role: 'OWNER' })
    mockedConsent.revokeConsentGrant.mockResolvedValue(undefined as never)
    const res = await request(consentApp)
      .delete('/api/consent-grants/grant-1')
      .set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(204)
  })

  it('allows OWNER to setup public profile', async () => {
    const token = tokenFor({ ...baseUser, role: 'OWNER' })
    mocked.publicProfile.findUnique.mockResolvedValue(null as never)
    mocked.publicProfile.upsert.mockResolvedValue({ id: 'p1', slug: 'my-org', isActive: true } as never)
    const res = await request(publicApp)
      .post('/api/public/setup')
      .set('Authorization', `Bearer ${token}`)
      .send({ slug: 'my-org', isActive: true })
    expect(res.status).toBe(200)
  })
})

describe('write-permission matrix', () => {
  const readOnlyRoles = ['ADVISOR', 'AUDITOR', 'PARTNER_READONLY'] as const

  for (const role of readOnlyRoles) {
    it(`blocks ${role} from creating an account`, async () => {
      const token = tokenFor({ ...baseUser, role })
      const res = await request(accountApp).post('/api/accounts').set('Authorization', `Bearer ${token}`).send({ name: 'X' })
      expect(res.status).toBe(403)
    })

    it(`blocks ${role} from creating a transaction`, async () => {
      const token = tokenFor({ ...baseUser, role })
      const res = await request(txApp).post('/api/transactions').set('Authorization', `Bearer ${token}`).send({})
      expect(res.status).toBe(403)
    })

    it(`blocks ${role} from creating a budget`, async () => {
      const token = tokenFor({ ...baseUser, role })
      const res = await request(budgetApp).post('/api/budgets').set('Authorization', `Bearer ${token}`).send({})
      expect(res.status).toBe(403)
    })

    it(`blocks ${role} from creating a recurring rule`, async () => {
      const token = tokenFor({ ...baseUser, role })
      const res = await request(recurringApp).post('/api/recurring-rules').set('Authorization', `Bearer ${token}`).send({})
      expect(res.status).toBe(403)
    })
  }

  it('blocks AGENT from creating an account', async () => {
    const token = tokenFor({ ...baseUser, role: 'AGENT' })
    const res = await request(accountApp).post('/api/accounts').set('Authorization', `Bearer ${token}`).send({ name: 'X' })
    expect(res.status).toBe(403)
  })

  it('allows OWNER to reach account creation handler (not 403)', async () => {
    const token = tokenFor({ ...baseUser, role: 'OWNER' })
    const res = await request(accountApp).post('/api/accounts').set('Authorization', `Bearer ${token}`).send({})
    expect(res.status).not.toBe(403)
  })

  it('allows AUDITOR to read transactions (200)', async () => {
    const token = tokenFor({ ...baseUser, role: 'AUDITOR' })
    mockedTx.listByOrg.mockResolvedValue([] as never)
    const res = await request(txApp).get('/api/transactions').set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(200)
  })
})
