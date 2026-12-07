import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DebtCollectionModal } from '../components/DebtCollectionModal';
import { cashbookService } from '../../cashbook/services/cashbookService';
import type { CustomerDto } from '../types/customer.types';
import type { CashAccount } from '../../cashbook/types/cashbook.types';

const mockCustomer: CustomerDto = {
  id: 'cust-123',
  tenantId: 'tenant-1',
  customerCode: 'KH001',
  fullName: 'Nguyễn Văn Test',
  phoneNumber: '0987654321',
  currentDebtAR: 5000000,
  membershipTier: 'Silver',
  loyaltyPoints: 100,
  totalSpending: 20000000,
  status: 'Active',
  createdAt: '2026-01-01',
};

const mockAccounts: CashAccount[] = [
  {
    id: 'acc-cash-till',
    branchId: 'b-1',
    branchName: 'Chi nhánh 1',
    accountName: 'Két tiền quầy thu ngân',
    accountType: 'CASH',
    isSafeDeposit: false,
    currentBalance: 5000000,
    isActive: true,
  },
  {
    id: 'acc-cash-safe',
    branchId: 'b-1',
    branchName: 'Chi nhánh 1',
    accountName: 'Két sắt chủ tiệm',
    accountType: 'CASH',
    isSafeDeposit: true,
    currentBalance: 20000000,
    isActive: true,
  },
  {
    id: 'acc-bank-1',
    branchId: 'b-1',
    branchName: 'Chi nhánh 1',
    accountName: 'Vietcombank Doanh Nghiệp',
    accountNumber: '0071001234567',
    bankName: 'Vietcombank',
    bankCode: 'VCB',
    accountHolderName: 'NGUYEN VAN TEST',
    accountType: 'BANK',
    currentBalance: 80000000,
    isActive: true,
    isDefault: true,
    sepayConnectionStatus: 'NotConfigured',
    tenantPrefix: 'AN02',
  },
  {
    id: 'acc-bank-2',
    branchId: 'b-1',
    branchName: 'Chi nhánh 1',
    accountName: 'MBBank Số Đẹp',
    accountNumber: '999988887777',
    bankName: 'MBBank',
    bankCode: 'MB',
    accountHolderName: 'CONG TY TEST',
    accountType: 'BANK',
    currentBalance: 30000000,
    isActive: true,
    sepayConnectionStatus: 'NotConfigured',
    tenantPrefix: 'AN02',
  },
  {
    id: 'acc-bank-sepay',
    branchId: 'b-1',
    branchName: 'Chi nhánh 1',
    accountName: 'ACB SePay Tự Động',
    accountNumber: '1122334455',
    bankName: 'ACB',
    bankCode: 'ACB',
    accountHolderName: 'CUA HANG TEST',
    accountType: 'BANK',
    currentBalance: 45000000,
    isActive: true,
    sepayConnectionStatus: 'Connected',
    tenantPrefix: 'AN02',
  },
];

describe('DebtCollectionModal - Two-Drawer Rule & SePay Auto Reconciliation', () => {
  const openModal = () =>
    render(
      <DebtCollectionModal
        isOpen
        onClose={vi.fn()}
        customer={mockCustomer}
        onConfirm={vi.fn()}
        isSubmitting={false}
      />
    );

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(cashbookService, 'getCashAccounts').mockResolvedValue(mockAccounts);
  });

  it('waits for a positive amount, then uses the selected real account and encoded payment details', async () => {
    openModal();
    await waitFor(() => expect(screen.getByLabelText(/Tài khoản ngân hàng nhận tiền/)).toHaveProperty('value', 'acc-bank-1'));
    expect(screen.queryByRole('img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Thu hết/ }));
    let url = new URL((screen.getByRole('img') as HTMLImageElement).src);
    expect(url.hostname).toBe('img.vietqr.io');
    expect(url.pathname).toBe('/image/VCB-0071001234567-compact2.svg');
    expect(url.searchParams.get('amount')).toBe('5000000');
    expect(url.searchParams.get('accountName')).toBe('NGUYEN VAN TEST');
    expect(url.searchParams.get('addInfo')).toBe('THU NO KH NGUYEN VAN TEST');
    fireEvent.change(screen.getByLabelText(/Tài khoản ngân hàng nhận tiền/), { target: { value: 'acc-bank-2' } });
    url = new URL((screen.getByRole('img') as HTMLImageElement).src);
    expect(url.pathname).toBe('/image/MB-999988887777-compact2.svg');
    expect(url.searchParams.get('accountName')).toBe('CONG TY TEST');
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByRole('alert').textContent).toContain('Không tải được ảnh QR');
    expect(screen.getByText('999988887777')).toBeDefined();
  });

  it('never substitutes a demo account when bank configuration is missing', async () => {
    vi.mocked(cashbookService.getCashAccounts).mockResolvedValue(mockAccounts.map((a) => ({ ...a, bankCode: undefined })));
    openModal();
    await waitFor(() => expect(screen.getByLabelText(/Tài khoản ngân hàng nhận tiền/)).toHaveProperty('value', 'acc-bank-1'));
    fireEvent.click(screen.getByRole('button', { name: /Thu hết/ }));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('chưa đủ thông tin');
    expect((screen.getByRole('button', { name: /Thu 5.000.000/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('excludes Till (Két quầy) and only lists Safe (Két sắt) when user chooses Tiền mặt', async () => {
    openModal();
    await waitFor(() => {
      expect(cashbookService.getCashAccounts).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: /Tiền mặt/i }));

    const select = screen.getByLabelText(/Két sắt chi nhánh nhận tiền/i) as HTMLSelectElement;
    const options = Array.from(select.querySelectorAll('option'));
    expect(options.length).toBe(1);
    expect(options[0].textContent).toContain('Két sắt chủ tiệm');
    expect(options[0].textContent).not.toContain('Két tiền quầy');
    expect(select.value).toBe('acc-cash-safe');
  });

  it('uses THUNO customerCode QR content and disables manual submit when SePay Connected bank is selected', async () => {
    openModal();
    await waitFor(() => expect(screen.getByLabelText(/Tài khoản ngân hàng nhận tiền/)).toHaveProperty('value', 'acc-bank-1'));

    fireEvent.click(screen.getByRole('button', { name: /Thu hết/ }));
    fireEvent.change(screen.getByLabelText(/Tài khoản ngân hàng nhận tiền/), { target: { value: 'acc-bank-sepay' } });

    const img = screen.getByRole('img') as HTMLImageElement;
    const url = new URL(img.src);
    expect(url.searchParams.get('addInfo')).toBe('AN02 THUNO KH001');
    expect(screen.getByText(/Đối soát tự động SePay đang hoạt động/i)).toBeDefined();
    expect(screen.queryByRole('checkbox', { name: /đã kiểm tra tiền vào tài khoản/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Thu 5.000.000/ })).toBeNull();
  });

  it('submits selected Safe account when confirming cash debt collection', async () => {
    const handleConfirm = vi.fn().mockResolvedValue(undefined);

    render(
      <DebtCollectionModal
        isOpen={true}
        onClose={vi.fn()}
        customer={mockCustomer}
        onConfirm={handleConfirm}
        isSubmitting={false}
      />
    );

    await waitFor(() => {
      expect(cashbookService.getCashAccounts).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: /Tiền mặt/i }));
    fireEvent.click(screen.getByRole('button', { name: /Thu hết/i }));
    fireEvent.click(screen.getByRole('button', { name: /Thu 5.000.000/i }));

    await waitFor(() => {
      expect(handleConfirm).toHaveBeenCalledWith(
        expect.objectContaining({
          customerId: 'cust-123',
          amount: 5000000,
          method: 'Cash',
          targetAccountId: 'acc-cash-safe',
        })
      );
    });
  });

  it('requires manual bank confirmation and clears it when the amount changes for manual VietQR bank', async () => {
    openModal();
    await waitFor(() => expect((screen.getByLabelText(/Tài khoản ngân hàng nhận tiền/i) as HTMLSelectElement).value).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Thu hết/i }));
    const confirmation = screen.getByRole('checkbox', { name: /đã kiểm tra tiền vào tài khoản/i });
    const submit = screen.getByRole('button', { name: /^Thu 5.000.000/ });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(confirmation);
    expect((submit as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Thu một nửa/i }));
    expect((confirmation as HTMLInputElement).checked).toBe(false);
    expect((submit as HTMLButtonElement).disabled).toBe(true);
  });
});
