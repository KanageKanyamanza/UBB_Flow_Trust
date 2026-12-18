import { describe, it, expect } from 'vitest'
import { getTrustGrade } from '../utils/trust-grade.js'

describe('getTrustGrade', () => {
  it('maps score boundaries to the expected grade', () => {
    expect(getTrustGrade(90)).toBe('AAA')
    expect(getTrustGrade(89)).toBe('AA')
    expect(getTrustGrade(80)).toBe('AA')
    expect(getTrustGrade(70)).toBe('A')
    expect(getTrustGrade(60)).toBe('BBB')
    expect(getTrustGrade(59)).toBe('BB')
    expect(getTrustGrade(50)).toBe('BB')
    expect(getTrustGrade(49)).toBe('B')
    expect(getTrustGrade(0)).toBe('B')
  })
})
