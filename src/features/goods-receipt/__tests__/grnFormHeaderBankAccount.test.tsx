import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GrnFormHeaderCard } from '../components/form/GrnFormHeaderCard';
import type { CashAccount } from '../../cashbook/types/cashbook.types';

const mockBankAccounts: CashAccount[] = [
  {
    id: 'bank-cn1',
    branchId: 'b-1',
    branchName: 'Chi nhánh 1',
    accountName: 'Vietcombank CN1',
    accountType: 'BANK',
    currentBalance: 0,
    isActive: true,
    isDefault: true,
  },
  {
    id: 'bank-shared',
    branchId: 'ALL',
    branchName: 'Toàn cửa hàng',
    accountName: 'Techcombank Shared',
    accountType: 'BANK',
    currentBalance: 5000000,
    isActive: true,
  },
];

describe('GrnFormHeaderCard - Bank disbursement account selector', () => {
  const baseProps = {
    grnNo: '(Tự sinh khi lưu)',
    branchId: 'b-1',
    branches: [{ id: 'b-1', label: 'BR-01 — Chi nhánh 1' }],
    suppliers: [],
    supplierId: 'sup-1',
    supplierName: 'NCC Prod',
    receiptTime: '2026-12-10T17:00',
    invoiceNo: '',
    subTotal: 7000,
    discountAmount: 0,
    grandTotal: 7000,
    paidAmount: 7000,
    paymentMethod: 'BANK_TRANSFER' as const,
    bankAccounts: mockBankAccounts,
    cashbookAccountId: 'bank-cn1',
    role: 'store_owner' as const,
    onBranchChange: vi.fn(),
    onInvoiceNoChange: vi.fn(),
    onDiscountAmountChange: vi.fn(),
    onPaidAmountChange: vi.fn(),
    onPaymentMethodChange: vi.fn(),
    onCashbookAccountChange: vi.fn(),
    onRetryLoadBankAccounts: vi.fn(),
  };

  it('shows branch and shared bank accounts, warns on insufficient balance, and notifies selection changes', () => {
    const onCashbookAccountChange = vi.fn();
    render(
      <GrnFormHeaderCard
        {...baseProps}
        onCashbookAccountChange={onCashbookAccountChange}
      />
    );

    const select = screen.getByLabelText('Tài khoản ngân hàng chi') as HTMLSelectElement;
    expect(select.value).toBe('bank-cn1');
    const labels = Array.from(select.options).map((o) => o.textContent || '');
    expect(labels.some((l) => l.includes('Techcombank Shared (Dùng chung)'))).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('chưa đủ trả 7.000 đ');

    fireEvent.change(select, { target: { value: 'bank-shared' } });
    expect(onCashbookAccountChange).toHaveBeenCalledWith('bank-shared');
  });

  it('shows load error with retry button when bank accounts fail to load', () => {
    const onRetry = vi.fn();
    render(
      <GrnFormHeaderCard
        {...baseProps}
        bankAccounts={[]}
        cashbookAccountId=""
        bankAccountLoadError="Không thể tải danh sách tài khoản ngân hàng."
        onRetryLoadBankAccounts={onRetry}
      />
    );

    expect(screen.getByRole('alert').textContent).toContain(
      'Không thể tải danh sách tài khoản ngân hàng.'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('hides bank account selector for CASH payment or employee role', () => {
    const { rerender } = render(
      <GrnFormHeaderCard {...baseProps} paymentMethod="CASH" />
    );
    expect(screen.queryByLabelText('Tài khoản ngân hàng chi')).toBeNull();

    rerender(<GrnFormHeaderCard {...baseProps} role="employee" />);
    expect(screen.queryByLabelText('Tài khoản ngân hàng chi')).toBeNull();
  });

  it('locks the employee branch selector even without a branch query parameter', () => {
    const { container } = render(<GrnFormHeaderCard {...baseProps} role="employee" employeeBranchId="" />);
    const branchSelect = container.querySelector('select') as HTMLSelectElement;
    expect(branchSelect.disabled).toBe(true);
  });
});
