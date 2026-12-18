import { describe, it, expect } from 'vitest'
import { authLimiterOptions, apiLimiterOptions } from '../config/rate-limit.js'

describe('rate limit options', () => {
  it('auth limiter skips successful requests and allows 10 attempts per 15 min', () => {
    expect(authLimiterOptions.skipSuccessfulRequests).toBe(true)
    expect(authLimiterOptions.limit).toBe(10)
    expect(authLimiterOptions.windowMs).toBe(15 * 60 * 1000)
  })

  it('global api limiter allows 1000 requests per 15 min', () => {
    expect(apiLimiterOptions.limit).toBe(1000)
    expect(apiLimiterOptions.windowMs).toBe(15 * 60 * 1000)
  })
})
