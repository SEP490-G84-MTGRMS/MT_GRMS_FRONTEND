import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { InternalTransferModal } from '../components/InternalTransferModal';
import { cashbookService } from '../services/cashbookService';
import type { CashAccount } from '../types/cashbook.types';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAFE_ZERO: CashAccount = {
  id: 'safe-1',
  branchId: 'br-1',
  branchName: 'Chi nhánh 1',
  accountName: 'Két sắt CN1',
  accountType: 'CASH',
  isSafeDeposit: true,
  currentBalance: 0,
  isActive: true,
};

const TILL_ACC: CashAccount = {
  id: 'till-1',
  branchId: 'br-1',
  branchName: 'Chi nhánh 1',
  accountName: 'Két quầy CN1',
  accountType: 'CASH',
  isSafeDeposit: false,
  currentBalance: 500_000,
  isActive: true,
};

const BANK_ACC: CashAccount = {
  id: 'bank-1',
  branchId: 'br-1',
  branchName: 'Chi nhánh 1',
  accountName: 'Vietcombank CN1',
  accountType: 'BANK',
  isSafeDeposit: false,
  currentBalance: 10_000_000,
  isActive: true,
};

describe('InternalTransferModal (Chuyển quỹ nội bộ hợp nhất 1 form)', () => {
  it('chỉ có 1 form duy nhất không chia tab, hiện nút Nạp vốn khi Két sắt = 0 và hỗ trợ Đảo chiều', async () => {
    const onQuickDepositSafe = vi.fn();

    render(
      <InternalTransferModal
        isOpen
        onClose={vi.fn()}
        accounts={[SAFE_ZERO, TILL_ACC, BANK_ACC]}
        onSuccess={vi.fn()}
        onQuickDepositSafe={onQuickDepositSafe}
      />
    );

    // Không còn 2 tab phức tạp
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Chuyển quỹ nội bộ' })).toBeTruthy();

    // Khi Két sắt = 0 hiện nút nạp vốn nhanh
    const quickDepositBtn = screen.getByRole('button', { name: /Nạp vốn vào Két sắt/i });
    fireEvent.click(quickDepositBtn);
    expect(onQuickDepositSafe).toHaveBeenCalledWith(SAFE_ZERO);

    // Đảo chiều đổi Từ quỹ (Két sắt) <-> Đến quỹ (Két quầy)
    fireEvent.click(screen.getByRole('button', { name: /Đảo chiều/i }));
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Từ quỹ nguồn' }).textContent).toContain(
        'Két quầy CN1'
      );
      expect(screen.getByRole('combobox', { name: 'Đến quỹ đích' }).textContent).toContain(
        'Két sắt CN1'
      );
    });
  });

  it('gửi duy nhất API transferFunds kèm Idempotency-Key, chỉ hiện quỹ cùng chi nhánh hoặc ngân hàng dùng chung', async () => {
    const safeWithFunds: CashAccount = { ...SAFE_ZERO, currentBalance: 5_000_000 };
    const safeBranch2: CashAccount = {
      id: 'safe-2',
      branchId: 'br-2',
      branchName: 'Chi nhánh 2',
      accountName: 'Két sắt CN2',
      accountType: 'CASH',
      isSafeDeposit: true,
      currentBalance: 3_000_000,
      isActive: true,
    };
    const transferSpy = vi.spyOn(cashbookService, 'transferFunds').mockResolvedValue({
      payment: {} as never,
      receipt: {} as never,
    });
    const onSuccess = vi.fn();

    render(
      <InternalTransferModal
        isOpen
        onClose={vi.fn()}
        accounts={[safeWithFunds, TILL_ACC, BANK_ACC, safeBranch2]}
        onSuccess={onSuccess}
      />
    );

    expect(
      screen.getByText(/hỗ trợ nạp thêm tiền vào két quầy và tự động cập nhật số liệu ca/i)
    ).toBeTruthy();

    // Q3-B: Mở dropdown Đến quỹ đích -> không chứa Két sắt CN2 (khác chi nhánh)
    fireEvent.click(screen.getByRole('combobox', { name: 'Đến quỹ đích' }));
    const destLabels = screen.getAllByRole('option').map((o) => o.textContent || '');
    expect(destLabels.some((t) => t.includes('Két sắt CN2'))).toBe(false);
    fireEvent.click(screen.getByRole('option', { name: 'Két quầy CN1' }));

    fireEvent.change(screen.getByLabelText(/Số tiền chuyển/i), { target: { value: '300000' } });
    fireEvent.change(screen.getByLabelText(/Ghi chú chuyển quỹ/i), {
      target: { value: 'Cấp thêm tiền lẻ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận chuyển quỹ/i }));

    await waitFor(() => expect(transferSpy).toHaveBeenCalledTimes(1));
    expect(transferSpy.mock.calls[0][0]).toEqual({
      fromAccountId: 'safe-1',
      toAccountId: 'till-1',
      amount: 300_000,
      note: 'Cấp thêm tiền lẻ',
    });
    expect(typeof transferSpy.mock.calls[0][1]).toBe('string');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });
});
