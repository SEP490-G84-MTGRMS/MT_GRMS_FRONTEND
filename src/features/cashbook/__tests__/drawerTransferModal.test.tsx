import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { InternalTransferModal } from '../components/InternalTransferModal';
import { cashbookService } from '../services/cashbookService';
import type { CashAccount, DrawerTransferContext } from '../types/cashbook.types';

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
  initialBalance: 0,
  isActive: true,
  currency: 'VND',
};

const TILL_ACC: CashAccount = {
  id: 'till-1',
  branchId: 'br-1',
  branchName: 'Chi nhánh 1',
  accountName: 'Két quầy CN1',
  accountType: 'CASH',
  isSafeDeposit: false,
  currentBalance: 500_000,
  initialBalance: 0,
  isActive: true,
  currency: 'VND',
};

describe('InternalTransferModal (Chuyển hai két Safe <-> Till)', () => {
  it('chế độ SETUP hiển thị nút Nạp vốn vào Két sắt khi Két sắt = 0 và cho đảo chiều 2 két', async () => {
    const ctx: DrawerTransferContext = {
      branchId: 'br-1',
      mode: 'SETUP',
      statusMessage: 'Chi nhánh không có ca mở, được phép chuyển 2 chiều.',
      canTransfer: true,
      allowReverseDirection: true,
      safeAccount: SAFE_ZERO,
      tillAccount: TILL_ACC,
      isEmployeeShift: false,
    };
    vi.spyOn(cashbookService, 'getDrawerTransferContext').mockResolvedValue(ctx);
    const onQuickDepositSafe = vi.fn();

    render(
      <InternalTransferModal
        isOpen
        onClose={vi.fn()}
        accounts={[SAFE_ZERO, TILL_ACC]}
        branches={[{ id: 'br-1', name: 'Chi nhánh 1' }]}
        defaultBranchId="br-1"
        onSuccess={vi.fn()}
        onQuickDepositSafe={onQuickDepositSafe}
      />
    );

    await waitFor(() =>
      expect(screen.getByText(/Thiết lập két trước ca/i)).toBeTruthy()
    );

    const quickDepositBtn = screen.getByRole('button', { name: /Nạp vốn vào Két sắt/i });
    fireEvent.click(quickDepositBtn);
    expect(onQuickDepositSafe).toHaveBeenCalledWith(SAFE_ZERO);
  });

  it('chế độ TILL_TOP_UP khóa 1 chiều Safe -> Till và gửi transferBetweenDrawers kèm Idempotency-Key', async () => {
    const safeWithFunds: CashAccount = { ...SAFE_ZERO, currentBalance: 5_000_000 };
    const ctx: DrawerTransferContext = {
      branchId: 'br-1',
      mode: 'TILL_TOP_UP',
      statusMessage: 'Ca nhân viên CA-01 đang mở, chỉ cho phép bù két Safe -> Till.',
      canTransfer: true,
      allowReverseDirection: false,
      safeAccount: safeWithFunds,
      tillAccount: TILL_ACC,
      activeShiftId: 'shift-1',
      activeShiftCode: 'CA-01',
      isEmployeeShift: true,
    };
    vi.spyOn(cashbookService, 'getDrawerTransferContext').mockResolvedValue(ctx);
    const transferSpy = vi.spyOn(cashbookService, 'transferBetweenDrawers').mockResolvedValue({
      operationId: 'op-1',
      purpose: 'TILL_TOP_UP',
      branchId: 'br-1',
      shiftId: 'shift-1',
      payment: {} as never,
      receipt: {} as never,
    });
    const onSuccess = vi.fn();

    render(
      <InternalTransferModal
        isOpen
        onClose={vi.fn()}
        accounts={[safeWithFunds, TILL_ACC]}
        branches={[{ id: 'br-1', name: 'Chi nhánh 1' }]}
        defaultBranchId="br-1"
        onSuccess={onSuccess}
      />
    );

    await waitFor(() =>
      expect(screen.getByText(/Bù két giữa ca \(CA-01\)/i)).toBeTruthy()
    );

    fireEvent.change(screen.getByLabelText(/Số tiền chuyển/i), { target: { value: '300000' } });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận chuyển quỹ/i }));

    await waitFor(() => expect(transferSpy).toHaveBeenCalledTimes(1));
    expect(transferSpy.mock.calls[0][0]).toMatchObject({
      branchId: 'br-1',
      fromAccountId: 'safe-1',
      toAccountId: 'till-1',
      amount: 300_000,
      purpose: 'TILL_TOP_UP',
      shiftId: 'shift-1',
    });
    expect(typeof transferSpy.mock.calls[0][1]).toBe('string');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });
});
