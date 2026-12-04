import { describe, it, expect } from 'vitest';
import { isVietnamPhone, normalizeVietnamPhone } from '../lib/vietnamPhone';

describe('Vietnam supplier phone', () => {
  it.each(['0901234567', '+84 901 234 567', '02412345678', '0351234567'])('accepts %s', phone => {
    expect(isVietnamPhone(phone)).toBe(true);
  });
  it.each(['09999999', '0123456789', '+12025550123', '09012345678', 'abc', ''])('rejects %s', phone => {
    expect(isVietnamPhone(phone)).toBe(false);
  });
  it('normalizes international and local formatting consistently', () => {
    expect(normalizeVietnamPhone('+84 (901) 234-567')).toBe('0901234567');
  });
});
