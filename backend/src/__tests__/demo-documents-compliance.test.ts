import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../config/prisma.js', () => ({
  default: {
    document: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    documentVersion: { create: vi.fn(), deleteMany: vi.fn() },
    checklistTemplate: { findUnique: vi.fn() },
    auditLog: { findMany: vi.fn() },
  },
}))

vi.mock('../services/storage.service.js', () => ({
  storageService: { storeFile: vi.fn(), deleteFile: vi.fn() },
}))

vi.mock('../services/score-queue.service.js', () => ({
  scoreQueue: { enqueue: vi.fn() },
}))

vi.mock('../services/redis.service.js', () => ({
  RedisService: { invalidatePattern: vi.fn(), get: vi.fn(), set: vi.fn(), del: vi.fn() },
}))

import prisma from '../config/prisma.js'
import { storageService } from '../services/storage.service.js'
import { DocumentService } from '../services/document.service.js'
import { ComplianceService } from '../services/compliance.service.js'

const mocked = vi.mocked(prisma, true)
const mockedStorage = vi.mocked(storageService, true)

const fakeFile = {
  originalname: 'doc.pdf',
  mimetype: 'application/pdf',
  size: 123,
  buffer: Buffer.from('x'),
} as any

beforeEach(() => vi.clearAllMocks())

describe('DocumentService', () => {
  it('creates a document with SUBMITTED status', async () => {
    mockedStorage.storeFile.mockResolvedValue('uploads/doc.pdf' as never)
    mocked.document.create.mockResolvedValue({ id: 'd1', status: 'SUBMITTED', versions: [] } as never)

    const doc = await DocumentService.createDocument('org1', { type: 'RCCM', name: 'RCCM' }, fakeFile)

    expect(mocked.document.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'SUBMITTED', type: 'RCCM', name: 'RCCM', orgId: 'org1' }),
    }))
    expect((doc as any).status).toBe('SUBMITTED')
  })

  it('sets document to SUBMITTED after adding a new version', async () => {
    mocked.document.findFirst.mockResolvedValue({ id: 'd1', orgId: 'org1' } as never)
    mockedStorage.storeFile.mockResolvedValue('uploads/doc-v2.pdf' as never)
    mocked.documentVersion.create.mockResolvedValue({ id: 'v2' } as never)
    mocked.document.update.mockResolvedValue({ id: 'd1', status: 'SUBMITTED' } as never)

    await DocumentService.addVersion('d1', 'org1', fakeFile)

    expect(mocked.document.update).toHaveBeenCalledWith({
      where: { id: 'd1' },
      data: { status: 'SUBMITTED' },
    })
  })

  it('allows deleting a SUBMITTED document', async () => {
    mocked.document.findFirst.mockResolvedValue({
      id: 'd1', orgId: 'org1', status: 'SUBMITTED', versions: [{ fileUrl: 'uploads/doc.pdf' }],
    } as never)
    mockedStorage.deleteFile.mockResolvedValue(undefined as never)
    mocked.documentVersion.deleteMany.mockResolvedValue({ count: 1 } as never)
    mocked.document.delete.mockResolvedValue({ id: 'd1' } as never)

    await expect(DocumentService.deleteDocument('d1', 'org1')).resolves.toMatchObject({ id: 'd1' })
  })

  it('refuses deleting a VERIFIED document', async () => {
    mocked.document.findFirst.mockResolvedValue({
      id: 'd2', orgId: 'org1', status: 'VERIFIED', versions: [],
    } as never)

    await expect(DocumentService.deleteDocument('d2', 'org1')).rejects.toThrow(/DRAFT ou SUBMITTED/)
  })
})

describe('ComplianceService.getMissingDocuments', () => {
  it('puts a SUBMITTED matching document in inReview, not missing', async () => {
    mocked.checklistTemplate.findUnique.mockResolvedValue({
      market: 'LOCAL',
      requirements: ["Registre du Commerce (RCCM)", "Statuts de l'entreprise"],
    } as never)
    mocked.document.findMany.mockResolvedValue([
      { type: 'RCCM', status: 'SUBMITTED' },
    ] as never)

    const result = await ComplianceService.getMissingDocuments('org1', 'LOCAL')

    expect(result.inReview).toContain("Registre du Commerce (RCCM)")
    expect(result.missing).not.toContain("Registre du Commerce (RCCM)")
    expect(result.missing).toContain("Statuts de l'entreprise")
  })
})
