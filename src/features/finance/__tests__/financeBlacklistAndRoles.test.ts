import { describe, it, expect } from 'vitest';
import { formatDate, formatMoney } from '../utils/formatters';

describe('Finance UI Blacklist & Core Formatter Audit', () => {
  describe('Blacklist UI Strings Scanning', () => {
    const financeModules = import.meta.glob(
      [
        '../../finance/**/*.{ts,tsx}',
        '../../cashbook/**/*.{ts,tsx}',
        '../../customer-crm/**/*.{ts,tsx}',
        '../../reports-pnl/**/*.{ts,tsx}',
        '../../household-tax/**/*.{ts,tsx}',
        '../../pos/pages/CashierShiftDashboardPage.tsx',
      ],
      { query: '?raw', import: 'default', eager: true }
    );

    const bannedKeywords = [
      'Quản Lý Chi Phí Dịch Vụ & Vận Hành (FE-07)',
      '(Customer CRM & Accounts Receivable)',
      '(FE-10)',
      '(FE-17)',
      '(FE-19)',
      'Ghi nhận chi phí vận hành (Poka-yoke)',
    ];

    it('should not contain banned legacy FE codes in page titles or user-facing labels', () => {
      Object.entries(financeModules).forEach(([filePath, content]) => {
        if (filePath.includes('.test.')) return;
        const text = typeof content === 'string' ? content : '';
        bannedKeywords.forEach((banned) => {
          expect(text).not.toContain(banned);
        });
      });
    });
  });

  describe('Core Finance Formatters', () => {
    it('should correctly format money with dot thousand separator and trailing đ', () => {
      expect(formatMoney(1250000)).toBe('1.250.000đ');
      expect(formatMoney(0)).toBe('0đ');
      expect(formatMoney(-50000)).toBe('−50.000đ');
    });

    it('should format ISO dates as dd/mm/yyyy', () => {
      expect(formatDate('2026-10-27T08:00:00Z')).toBe('27/10/2026');
      expect(formatDate(null)).toBe('');
    });
  });
});
