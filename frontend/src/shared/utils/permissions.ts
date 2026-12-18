export type FinanceRole = 'OWNER' | 'FINANCE' | 'OPS' | 'AGENT' | 'ADVISOR' | 'AUDITOR' | 'PARTNER_READONLY' | string | null | undefined

export const canWriteFinance = (role: FinanceRole): boolean =>
  role === 'OWNER' || role === 'FINANCE' || role === 'OPS' || role === 'AGENT'

export const canWriteAccounts = (role: FinanceRole): boolean =>
  role === 'OWNER' || role === 'FINANCE'
