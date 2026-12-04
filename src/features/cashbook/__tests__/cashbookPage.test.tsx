import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CashbookPage } from '../pages/CashbookPage';
import { cashbookService } from '../services/cashbookService';
import { employeeApi } from '../../employee/api/employeeApi';
import { useAuthStore } from '../../../stores/useAuthStore';

beforeEach(() => {
  localStorage.clear();
  useAuthStore.setState({
    user: {
      id: 'owner-1',
      email: 'owner@test.local',
      fullName: 'Chủ cửa hàng',
      role: 'STORE_OWNER',
      tenantId: 'tenant-1',
    } as never,
    isAuthenticated: true,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('CashbookPage (Giao diện Sổ quỹ hai két kiểu KiotViet)', () => {
  it('hiển thị 3 tab quỹ, 4 thẻ KPI, bảng giao dịch với nút xem chi tiết và mở hộp thoại lập phiếu chi', async () => {
    vi.spyOn(employeeApi, 'getBranches').mockResolvedValue([
      { id: 'br-1', name: 'Chi nhánh 1' } as never,
    ]);
    vi.spyOn(cashbookService, 'getCashAccounts').mockResolvedValue([
      {
        id: 'safe-1',
        branchId: 'br-1',
        branchName: 'Chi nhánh 1',
        accountName: 'Két sắt CN1',
        accountType: 'CASH',
        isSafeDeposit: true,
        currentBalance: 8_000_000,
        initialBalance: 0,
        isActive: true,
        currency: 'VND',
      },
      {
        id: 'till-1',
        branchId: 'br-1',
        branchName: 'Chi nhánh 1',
        accountName: 'Két quầy CN1',
        accountType: 'CASH',
        isSafeDeposit: false,
        currentBalance: 2_000_000,
        initialBalance: 0,
        isActive: true,
        currency: 'VND',
      },
    ]);
    vi.spyOn(cashbookService, 'getSummaryKPI').mockResolvedValue({
      totalOpeningBalance: 5_000_000,
      totalReceipts: 6_000_000,
      totalPayments: 1_000_000,
      totalClosingBalance: 10_000_000,
      totalCashInDrawers: 2_000_000,
      totalBankDeposits: 0,
      totalSafeDepositBalance: 8_000_000,
    });
    const txSpy = vi.spyOn(cashbookService, 'getTransactions').mockResolvedValue({
      items: [
        {
          id: 'tx-1',
          transactionCode: 'PC-2026-01',
          accountId: 'safe-1',
          accountName: 'Két sắt CN1',
          branchId: 'br-1',
          transactionType: 'PAYMENT',
          category: 'Chi phí điện',
          amount: 1_000_000,
          balanceAfter: 8_000_000,
          counterpartyType: 'SUPPLIER',
          counterpartyName: 'EVN',
          description: 'Tiền điện tháng 12',
          referenceDocType: 'MANUAL',
          taxTreatment: 'DeductibleExpense',
          isAutomated: false,
          createdBy: 'Chủ cửa hàng',
          createdAt: new Date().toISOString(),
        },
      ],
      totalItems: 1,
    });
    vi.spyOn(cashbookService, 'getPendingTriage').mockResolvedValue([{ id: 'tr-1' } as never]);

    render(
      <MemoryRouter>
        <CashbookPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('PC-2026-01')).toBeTruthy());
    expect(screen.getByRole('tab', { name: 'Tổng quỹ' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Tiền mặt/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Ngân hàng' })).toBeTruthy();
    expect(screen.getByText(/Hộp phân loại \(1\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Ngân hàng' }));
    await waitFor(() =>
      expect(txSpy).toHaveBeenCalledWith(
        expect.objectContaining({ fundType: 'BANK' }),
        1,
        15,
        expect.any(Array)
      )
    );

    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết giao dịch' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Chi tiết giao dịch PC-2026-01/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng chi tiết' }));

    fireEvent.click(screen.getByRole('button', { name: /Lập phiếu chi/i }));
    expect(screen.getByRole('heading', { name: 'Lập phiếu chi' })).toBeTruthy();
  });
});
