import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoucherPrintModal } from '../components/vouchers/VoucherPrintModal';
import {
  extractPromotionApiError,
  stripVoucherConfigTag,
  toLocalDateInput,
} from '../api/promotionApi';
import type { VoucherBatchItem, VoucherCodeItem } from '../types/promotion.types';

const sampleCodes: VoucherCodeItem[] = Array.from({ length: 5 }, (_, idx) => ({
  id: `code-${idx + 1}`,
  code: `TET26-000${idx + 1}`,
  status: 'UNUSED',
  createdAt: '2026-01-01T00:00:00Z',
}));

const sampleBatch: VoucherBatchItem = {
  id: 'batch-1',
  batchCode: 'TET2026',
  name: 'Ưu đãi Tết 2026',
  discountType: 'FIXED_AMOUNT',
  discountValue: 50000,
  minOrderValue: 200000,
  totalQuantity: 5,
  usedQuantity: 0,
  startDate: '2026-01-01',
  endDate: '2099-12-31',
  status: 'ACTIVE',
  prefix: 'TET26',
  codes: sampleCodes,
  description: 'Áp dụng toàn hệ thống',
  allowWithPromotions: true,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('VoucherPrintModal (browser 58mm thermal print)', () => {
  it('toggles from closed to open without crashing on hook ordering', () => {
    const { rerender } = render(
      <VoucherPrintModal
        isOpen={false}
        onClose={vi.fn()}
        batch={sampleBatch}
        availableCodes={sampleCodes}
      />
    );

    expect(screen.queryByText(/In phiếu Voucher/i)).toBeNull();

    rerender(
      <VoucherPrintModal
        isOpen
        onClose={vi.fn()}
        batch={sampleBatch}
        availableCodes={sampleCodes}
      />
    );

    expect(screen.getByText(/In phiếu Voucher \(Khổ nhiệt 58mm\)/i)).toBeTruthy();
  });

  it('prints directly through browser print without calling localhost:3300 or fetch', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(
      <VoucherPrintModal
        isOpen
        onClose={vi.fn()}
        batch={sampleBatch}
        availableCodes={sampleCodes}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /In phiếu voucher/i }));

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('renders all 5 voucher slips in print area and hides 4th+ only via preview CSS class', () => {
    const { container } = render(
      <VoucherPrintModal
        isOpen
        onClose={vi.fn()}
        batch={sampleBatch}
        availableCodes={sampleCodes}
      />
    );

    const printArea = container.querySelector('#voucher-thermal-print-area');
    expect(printArea).not.toBeNull();

    const slips = printArea!.querySelectorAll('.pos-58-voucher-paper');
    expect(slips).toHaveLength(5);

    expect(slips[0].classList.contains('promo-voucher-preview-hidden')).toBe(false);
    expect(slips[2].classList.contains('promo-voucher-preview-hidden')).toBe(false);
    expect(slips[3].classList.contains('promo-voucher-preview-hidden')).toBe(true);
    expect(slips[4].classList.contains('promo-voucher-preview-hidden')).toBe(true);
    expect((slips[3] as HTMLElement).style.display).toBe('');
  });

  it('keeps a valid code selected when switching from BATCH mode to SINGLE mode', () => {
    render(
      <VoucherPrintModal
        isOpen
        onClose={vi.fn()}
        batch={sampleBatch}
        availableCodes={sampleCodes}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /In từng mã/i }));

    const printButton = screen.getByRole('button', { name: /In phiếu voucher/i }) as HTMLButtonElement;
    expect(printButton.disabled).toBe(false);
    expect(screen.getAllByText('TET26-0001').length).toBeGreaterThanOrEqual(1);
  });

  it('excludes USED codes from both BATCH and SINGLE modes and disables printing when none are UNUSED', () => {
    const mixedCodes: VoucherCodeItem[] = [
      { id: 'c-used', code: 'TET26-USED', status: 'USED', createdAt: '2026-01-01T00:00:00Z', orderCode: 'HD001' },
      { id: 'c-unused', code: 'TET26-FREE', status: 'UNUSED', createdAt: '2026-01-01T00:00:00Z' },
    ];

    const { rerender } = render(
      <VoucherPrintModal
        isOpen
        onClose={vi.fn()}
        batch={sampleBatch}
        initialCode={mixedCodes[0]}
        availableCodes={mixedCodes}
      />
    );

    // Chuyển sang SINGLE: dropdown chỉ hiển thị mã chưa dùng, tuyệt đối không chứa mã đã dùng
    fireEvent.click(screen.getByRole('button', { name: /In từng mã/i }));
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(['TET26-FREE']);
    expect(screen.queryByText('TET26-USED')).toBeNull();

    // Khi toàn bộ mã đều đã dùng -> không có phiếu nào để in và nút In bị khóa
    rerender(
      <VoucherPrintModal
        isOpen
        onClose={vi.fn()}
        batch={sampleBatch}
        availableCodes={[mixedCodes[0]]}
      />
    );
    const printButton = screen.getByRole('button', { name: /In phiếu voucher/i }) as HTMLButtonElement;
    expect(printButton.disabled).toBe(true);
    expect(screen.getByText(/Không có mã voucher chưa dùng nào để in/)).toBeTruthy();
  });

  it('prints branch-scoped label and condition instead of all-branches when batch targets specific branches', () => {
    const branchScopedBatch: VoucherBatchItem = {
      ...sampleBatch,
      branches: ['branch-bd'],
    };
    const branchMap = new Map<string, string>([
      ['branch-bd', 'An Nhiên Mart - Chi nhánh Ba Đình'],
    ]);

    render(
      <VoucherPrintModal
        isOpen
        onClose={vi.fn()}
        batch={branchScopedBatch}
        branchMap={branchMap}
        availableCodes={[sampleCodes[0]]}
      />
    );

    expect(screen.getByText('An Nhiên Mart - Chi nhánh Ba Đình')).toBeTruthy();
    expect(screen.getByText('- Chỉ áp dụng tại: An Nhiên Mart - Chi nhánh Ba Đình.')).toBeTruthy();
    expect(screen.queryByText('Toàn hệ thống chi nhánh')).toBeNull();
    expect(screen.queryByText('- Áp dụng tại toàn bộ các chi nhánh trong hệ thống.')).toBeNull();
  });
});

describe('promotionApi helpers', () => {
  it('strips [CONFIG_JSON] metadata tags from batch descriptions', () => {
    const raw = 'Khuyến mãi khai trương [CONFIG_JSON]{"allowWithPromotions":false}[/CONFIG_JSON]  ';
    expect(stripVoucherConfigTag(raw)).toBe('Khuyến mãi khai trương');
    expect(stripVoucherConfigTag(undefined)).toBe('');
  });

  it('formats ISO timestamps into YYYY-MM-DD local date strings', () => {
    expect(toLocalDateInput('')).toBe('');
    expect(toLocalDateInput('2026-06-15T12:00:00Z')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(toLocalDateInput('invalid-date')).toBe('invalid-da');
  });

  it('extracts backend error messages with fallback', () => {
    expect(
      extractPromotionApiError({ response: { data: { message: 'Mã đợt đã tồn tại' } } }, 'Lỗi mặc định')
    ).toBe('Mã đợt đã tồn tại');
    expect(extractPromotionApiError(null, 'Lỗi mặc định')).toBe('Lỗi mặc định');
  });
});
