import { describe, expect, it } from 'vitest';
import { fitsDecimal, validHotline } from '../utils/adminInputValidation';
import { validatePlanCode, validatePlanPricing, validatePlanQuotas } from '../utils/planValidation';

describe('Gói và cấu hình nền tảng', () => {
  it.each([NaN, Infinity, 0.001, 1e-7, -1, 1e16])('từ chối đơn giá %s', price => {
    expect(fitsDecimal(price, 2)).toBe(false);
    expect(validatePlanPricing(price, 0).isValid).toBe(false);
  });
  it.each([0, 0.01, 1.23, 9999999999999998])('chấp nhận đơn giá %s', price => expect(fitsDecimal(price, 2)).toBe(true));
  it.each([NaN, Infinity, 1.2, 2147483648])('từ chối hạn mức %s', value => {
    expect(validatePlanQuotas({ maxBranches: value, maxEmployees: 1, maxStorageGb: 2 }).isValid).toBe(false);
  });
  it('kiểm tra giới hạn mã gói', () => {
    expect(validatePlanCode('A'.repeat(50)).isValid).toBe(true);
    expect(validatePlanCode('A'.repeat(51)).isValid).toBe(false);
  });
  it.each([['1900 6522', true], ['+84 912-345-678', true], ['1234567', false], ['1234567890123456', false],
    ['1900abcd', false]] as const)('hotline %s', (phone, valid) => expect(validHotline(phone)).toBe(valid));
});
