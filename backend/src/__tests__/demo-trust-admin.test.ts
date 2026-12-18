import { describe, it, expect, vi, beforeEach } from 'vitest'
import request from 'supertest'

vi.mock('../config/prisma.js', () => ({
  default: {
    admin: { findUnique: vi.fn() },
    organization: { count: vi.fn() },
    user: { count: vi.fn() },
    document: { count: vi.fn() },
    trustScore: { findMany: vi.fn(), findFirst: vi.fn() },
    alert: { count: vi.fn() },
    auditLog: { create: vi.fn() },
  },
}))

vi.mock('../services/consent-grant.service.js', () => ({
  ConsentGrantService: {
    verifyToken: vi.fn(),
  },
}))

import prisma from '../config/prisma.js'
import { ConsentGrantService } from '../services/consent-grant.service.js'
import adminAnalyticsRouter from '../routes/admin/admin-analytics.routes.js'
import partnerRouter from '../routes/partner.routes.js'
import { makeApp, ADMIN_FIXTURE, adminToken } from './helpers.js'

const mocked = vi.mocked(prisma, true)
const mockedConsent = vi.mocked(ConsentGrantService, true)

const adminApp = makeApp('/api/admin/analytics', adminAnalyticsRouter)
const partnerApp = makeApp('/api/partner', partnerRouter)

function asAdmin() {
  mocked.admin.findUnique.mockResolvedValue(ADMIN_FIXTURE as never)
  return adminToken()
}

beforeEach(() => vi.clearAllMocks())

describe('GET /api/partner/trust-score', () => {
  it('returns the score with a grade', async () => {
    mockedConsent.verifyToken.mockResolvedValue({
      id: 'cg1',
      partnerName: 'Bank',
      purpose: 'loan',
      scope: 'trust:read',
      orgId: 'org1',
      expiresAt: new Date('2030-01-01'),
    } as never)
    mocked.trustScore.findFirst.mockResolvedValue({
      id: 'ts1',
      orgId: 'org1',
      score: 72,
      createdAt: new Date('2026-01-01'),
    } as never)
    mocked.auditLog.create.mockResolvedValue({} as never)

    const res = await request(partnerApp)
      .get('/api/partner/trust-score')
      .set('Authorization', 'Bearer fake-token')

    expect(res.status).toBe(200)
    expect(res.body.score).toBe(72)
    expect(res.body.grade).toBe('A')
  })
})

describe('GET /api/admin/analytics/overview (latest-per-org average)', () => {
  it('averages the latest score per org and ignores older history', async () => {
    const token = asAdmin()
    mocked.organization.count.mockResolvedValue(2 as never)
    mocked.user.count.mockResolvedValue(5 as never)
    mocked.document.count.mockResolvedValue(1 as never)
    mocked.alert.count.mockResolvedValue(0 as never)
    // Ordered desc: org1 latest=60, org1 old=10 (ignored), org2 latest=0
    mocked.trustScore.findMany.mockResolvedValue([
      { orgId: 'org1', score: 60 },
      { orgId: 'org1', score: 10 },
      { orgId: 'org2', score: 0 },
    ] as never)

    const res = await request(adminApp)
      .get('/api/admin/analytics/overview')
      .set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.body.avgTrustScore).toBe(30) // (60 + 0) / 2
  })
})
