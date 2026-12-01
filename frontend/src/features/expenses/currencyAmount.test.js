import { describe, expect, it } from 'vitest'
import { isFutureExpenseDate, minorToMajorInput, parseMajorAmount } from './currencyAmount'

describe('currency-specific amount entry', () => {
  it('converts decimal input to safe integer minor units without floating point rounding', () => {
    expect(parseMajorAmount('24.50', 'USD')).toBe(2450)
    expect(parseMajorAmount('4', 'JPY')).toBe(4)
    expect(parseMajorAmount('1.234', 'KWD')).toBe(1234)
    expect(minorToMajorInput(2450, 'USD')).toBe('24.50')
  })

  it('rejects unsupported currency codes, zero/negative amounts, and excess precision', () => {
    expect(() => parseMajorAmount('1', 'ZZZ')).toThrow(/ISO 4217/)
    expect(() => parseMajorAmount('0', 'USD')).toThrow(/greater than zero/)
    expect(() => parseMajorAmount('-1', 'USD')).toThrow(/valid positive amount/)
    expect(() => parseMajorAmount('1.01', 'JPY')).toThrow(/at most 0 decimal places/)
    expect(() => parseMajorAmount('1.0001', 'KWD')).toThrow(/at most 3 decimal places/)
  })

  it('rejects future expense dates while allowing today and past dates', () => {
    const now = new Date(2026, 11, 1, 12)
    expect(isFutureExpenseDate('2026-12-02', now)).toBe(true)
    expect(isFutureExpenseDate('2026-12-01', now)).toBe(false)
    expect(isFutureExpenseDate('2026-11-30', now)).toBe(false)
  })
})
