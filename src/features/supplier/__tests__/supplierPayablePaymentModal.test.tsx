import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SupplierPayablePaymentModal } from '../components/detail/SupplierPayablePaymentModal';
import { cashbookService } from '../../cashbook/services/cashbookService';
import { supplierApi } from '../api/supplierApi';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';
import type { SupplierSummary } from '../types/supplier.types';
import type { CashAccount } from '../../cashbook/types/cashbook.types';

const mockSupplier: SupplierSummary = {
  id: 'sup-1',
  code: 'NCC001',
  name: 'NCC Test 1210',
  contactPerson: 'Nguyen Van A',
  phone: '0912345678',
  email: 'ncc@test.vn',
  address: 'Ha Noi',
  taxCode: '0311223344',
  bankName: 'Vietcombank',
  bankAccount: '007100123456',
  accountHolder: 'NCC TEST',
  currentDebt: 600000,
  overdueDebt: 0,
  status: 'Active',
  createdAt: '2026-12-10T08:00:00Z',
};

const mockAccounts: CashAccount[] = [
  {
    id: 'till-cn1',
    branchId: 'b-1',
    branchName: 'Chi nhánh 1',
    accountName: 'Két quầy - Chi nhánh 1',
    accountType: 'CASH',
    isSafeDeposit: false,
    currentBalance: 5000000,
    isActive: true,
  },
  {
    id: 'safe-cn2',
    branchId: 'b-2',
    branchName: 'Chi nhánh 2',
    accountName: 'Két sắt - Chi nhánh 2',
    accountType: 'CASH',
    isSafeDeposit: true,
    currentBalance: 9000000,
    isActive: true,
  },
  {
    id: 'safe-cn1',
    branchId: 'b-1',
    branchName: 'Chi nhánh 1',
    accountName: 'Két sắt - Chi nhánh chính',
    accountType: 'CASH',
    isSafeDeposit: true,
    currentBalance: 10000000,
    isActive: true,
  },
  {
    id: 'bank-cn1-empty',
    branchId: 'b-1',
    branchName: 'Chi nhánh 1',
    accountName: 'Vietcombank CN1',
    bankName: 'Vietcombank',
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
    bankName: 'Techcombank',
    accountType: 'BANK',
    currentBalance: 5000000,
    isActive: true,
  },
];

describe('SupplierPayablePaymentModal - Two-Drawer Rule & Branch Scope', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useActiveBranchStore.setState({
      activeBranch: { id: 'b-1', code: 'BR-01', name: 'Chi nhánh 1' },
    });
    vi.spyOn(cashbookService, 'getCashAccounts').mockResolvedValue(mockAccounts);
    vi.spyOn(supplierApi, 'getOpenBills').mockResolvedValue([]);
  });

  it('scopes getCashAccounts by activeBranchId, excludes Till, and selects active branch Safe for CASH', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <SupplierPayablePaymentModal
        isOpen
        supplier={mockSupplier}
        currentDebt={600000}
        actorName="Chủ cửa hàng"
        isSubmitting={false}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    await waitFor(() => {
      expect(cashbookService.getCashAccounts).toHaveBeenCalledWith('b-1');
    });

    fireEvent.change(screen.getByTestId('select-ap-payment-method'), {
      target: { value: 'CASH' },
    });

    const select = screen.getByTestId('select-ap-payment-source') as HTMLSelectElement;
    await waitFor(() => {
      expect(select.value).toBe('safe-cn1');
    });

    const optionTexts = Array.from(select.options).map((o) => o.textContent || '');
    expect(optionTexts.some((t) => t.includes('Két quầy'))).toBe(false);
    expect(optionTexts.some((t) => t.includes('Két sắt - Chi nhánh chính'))).toBe(true);

    fireEvent.click(screen.getByTestId('btn-confirm-ap-payment'));

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentMethod: 'CASH',
          paymentSourceAccountId: 'safe-cn1',
          paymentSourceType: 2,
        }),
        expect.any(Object)
      );
    });
  });

  it('prefers sufficient shared Bank account over empty branch Bank for BANK_TRANSFER', async () => {
    render(
      <SupplierPayablePaymentModal
        isOpen
        supplier={mockSupplier}
        currentDebt={600000}
        actorName="Chủ cửa hàng"
        isSubmitting={false}
        onClose={vi.fn()}
        onConfirm={vi.fn().mockResolvedValue(undefined)}
      />
    );

    const select = screen.getByTestId('select-ap-payment-source') as HTMLSelectElement;
    await waitFor(() => {
      expect(select.value).toBe('bank-shared');
    });
    const optionTexts = Array.from(select.options).map((o) => o.textContent || '');
    expect(optionTexts.some((t) => t.includes('Techcombank Shared') && t.includes('(Dùng chung)'))).toBe(true);
  });
});
