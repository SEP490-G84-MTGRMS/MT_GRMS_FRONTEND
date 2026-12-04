import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { CashVoucherDialog } from '../components/CashVoucherDialog';
import type { CashAccount, LedgerTransaction } from '../types/cashbook.types';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_ACCOUNTS: CashAccount[] = [
  {
    id: 'acc-till-1',
    branchId: 'br-1',
    branchName: 'Chi nhánh 1',
    accountName: 'Két quầy POS #1',
    accountType: 'CASH',
    isSafeDeposit: false,
    currentBalance: 1_500_000,
    initialBalance: 0,
    isActive: true,
    currency: 'VND',
  },
  {
    id: 'acc-safe-1',
    branchId: 'br-1',
    branchName: 'Chi nhánh 1',
    accountName: 'Két sắt CN1',
    accountType: 'CASH',
    isSafeDeposit: true,
    currentBalance: 10_000_000,
    initialBalance: 0,
    isActive: true,
    currency: 'VND',
  },
  {
    id: 'acc-bank-1',
    branchId: 'br-1',
    branchName: 'Chi nhánh 1',
    accountName: 'VCB Chi nhánh 1',
    accountType: 'BANK',
    isSafeDeposit: false,
    currentBalance: 25_000_000,
    initialBalance: 0,
    isActive: true,
    currency: 'VND',
  },
];

describe('CashVoucherDialog (KiotViet Two-Drawer Rules)', () => {
  it('loại bỏ Két quầy (Till) khỏi danh sách chọn quỹ của chủ cửa hàng', () => {
    render(
      <CashVoucherDialog
        isOpen
        mode="PAYMENT"
        accounts={SAMPLE_ACCOUNTS}
        onClose={vi.fn()}
        onCreateReceipt={vi.fn()}
        onCreatePayment={vi.fn()}
      />
    );

    const select = screen.getByLabelText(/Quỹ \/ Tài khoản/i) as HTMLSelectElement;
    const optionTexts = Array.from(select.options).map((o) => o.textContent || '');
    expect(optionTexts.some((t) => t.includes('Két quầy POS'))).toBe(false);
    expect(optionTexts.some((t) => t.includes('Két sắt CN1'))).toBe(true);
    expect(optionTexts.some((t) => t.includes('VCB Chi nhánh 1'))).toBe(true);
  });

  it('hiển thị cảnh báo mềm NĐ 68/2026 khi chi tiền mặt >= 5 triệu được trừ thuế và gửi đúng TaxTreatment', async () => {
    const mockTx: LedgerTransaction = {
      id: 'tx-1',
      transactionCode: 'PC-001',
      accountId: 'acc-safe-1',
      accountName: 'Két sắt CN1',
      branchId: 'br-1',
      transactionType: 'PAYMENT',
      category: 'Chi phí điện',
      amount: 6_000_000,
      balanceAfter: 4_000_000,
      counterpartyType: 'SUPPLIER',
      counterpartyName: 'EVN',
      description: 'Tiền điện T12',
      referenceDocType: 'MANUAL',
      isAutomated: false,
      createdBy: 'Chủ cửa hàng',
      createdAt: new Date().toISOString(),
    };
    const onCreatePayment = vi.fn().mockResolvedValue(mockTx);

    render(
      <CashVoucherDialog
        isOpen
        mode="PAYMENT"
        accounts={SAMPLE_ACCOUNTS}
        defaultAccountId="acc-safe-1"
        onClose={vi.fn()}
        onCreateReceipt={vi.fn()}
        onCreatePayment={onCreatePayment}
      />
    );

    fireEvent.change(screen.getByLabelText(/Giá trị/i), { target: { value: '6000000' } });
    fireEvent.change(screen.getByLabelText(/Tên người nhận/i), { target: { value: 'EVN' } });

    expect(screen.getByText(/Nghị định 68\/2026/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(onCreatePayment).toHaveBeenCalledTimes(1));
    const [dto, idempotencyKey] = onCreatePayment.mock.calls[0];
    expect(dto.accountId).toBe('acc-safe-1');
    expect(dto.categoryCode).toBe('UTILITY_ELECTRIC');
    expect(dto.taxTreatment).toBe('DeductibleExpense');
    expect(dto.counterpartyName).toBe('EVN');
    expect(typeof idempotencyKey).toBe('string');
  });

  it('gửi NonDeductibleExpense khi người dùng bỏ tick tính vào chi phí được trừ', async () => {
    const onCreatePayment = vi.fn().mockResolvedValue({ id: 'tx-2', transactionCode: 'PC-002' });

    render(
      <CashVoucherDialog
        isOpen
        mode="PAYMENT"
        accounts={SAMPLE_ACCOUNTS}
        defaultAccountId="acc-safe-1"
        onClose={vi.fn()}
        onCreateReceipt={vi.fn()}
        onCreatePayment={onCreatePayment}
      />
    );

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    fireEvent.change(screen.getByLabelText(/Giá trị/i), { target: { value: '500000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(onCreatePayment).toHaveBeenCalledTimes(1));
    expect(onCreatePayment.mock.calls[0][0].taxTreatment).toBe('NonDeductibleExpense');
  });
});
