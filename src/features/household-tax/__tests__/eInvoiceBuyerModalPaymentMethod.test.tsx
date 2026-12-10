import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EInvoiceBuyerModal } from '../components/modals/EInvoiceBuyerModal';
import type { TaxRevenueBookRowDto } from '../types/householdTax';

const baseOrderRow: TaxRevenueBookRowDto = {
  sourceKind: 'POS_ORDER',
  sourceId: 'ord-01',
  documentCode: 'HD-20261210-001',
  documentDate: '2026-12-10',
  description: 'Bán hàng hóa lẻ tại quầy',
  branchId: 'br-01',
  branchName: 'Chi nhánh 1',
  grossAmount: 500000,
  discountAmount: 0,
  returnAmount: 0,
  netAmount: 500000,
  vatTaxableAmount: 500000,
  vatNonTaxableAmount: 0,
  paymentMethod: 'KHAC',
  isExcluded: false,
  excludeReason: null,
  eInvoiceId: null,
  eInvoiceReferenceCode: null,
  eInvoiceStatus: null,
};

describe('EInvoiceBuyerModal - payment method defaults and legacy MIXED confirmation', () => {
  it('defaults to KHAC (not TM) for a full-debt order', () => {
    render(
      <EInvoiceBuyerModal
        open={true}
        mode="create"
        orderRow={{ ...baseOrderRow, paymentMethod: 'KHAC' }}
        defaultSymbol="2C26MMT"
        isSaving={false}
        onClose={vi.fn()}
        onCreate={vi.fn().mockResolvedValue(undefined)}
        onUpdate={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(screen.getByText('Hình thức khác')).toBeTruthy();
  });

  it('requires explicit confirmation instead of defaulting to TM when orderRow.paymentMethod is null (legacy MIXED)', async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(
      <EInvoiceBuyerModal
        open={true}
        mode="create"
        orderRow={{ ...baseOrderRow, paymentMethod: null }}
        defaultSymbol="2C26MMT"
        isSaving={false}
        onClose={vi.fn()}
        onCreate={onCreate}
        onUpdate={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(screen.getByText('Chọn hình thức thanh toán...')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tạo hóa đơn điện tử' }));

    expect(await screen.findByText(/Vui lòng chọn hình thức thanh toán/)).toBeTruthy();
    expect(onCreate).not.toHaveBeenCalled();
  });
});
