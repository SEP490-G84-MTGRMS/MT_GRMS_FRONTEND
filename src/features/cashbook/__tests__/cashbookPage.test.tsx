import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CashbookPage } from '../pages/CashbookPage';
import { cashbookService } from '../services/cashbookService';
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

describe('CashbookPage (Giao diện Sổ quỹ thu chi chuẩn thiết kế)', () => {
  it('hiển thị 4 thẻ KPI, không còn bộ thẻ quỹ và Hộp phân loại, lọc Quỹ qua select và mở Chi tiết / Lập phiếu chi', async () => {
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
      {
        id: 'bank-1',
        branchId: 'br-1',
        branchName: 'Chi nhánh 1',
        accountName: 'Vietcombank CN1',
        accountType: 'BANK',
        isSafeDeposit: false,
        currentBalance: 15_000_000,
        initialBalance: 0,
        isActive: true,
        currency: 'VND',
      },
    ]);
    vi.spyOn(cashbookService, 'getSummaryKPI').mockResolvedValue({
      totalOpeningBalance: 20_000_000,
      totalReceipts: 6_000_000,
      totalPayments: 1_000_000,
      totalClosingBalance: 25_000_000,
      totalCashInDrawers: 2_000_000,
      totalBankDeposits: 15_000_000,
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
    const triageSpy = vi.spyOn(cashbookService, 'getPendingTriage').mockResolvedValue([{ id: 'tr-1' } as never]);

    render(
      <MemoryRouter>
        <CashbookPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('PC-2026-01')).toBeTruthy());

    // Đã bỏ bộ 4 thẻ quỹ và nút Hộp phân loại; không gọi API getPendingTriage
    expect(screen.queryByRole('group', { name: 'Chọn quỹ xem sổ' })).toBeNull();
    expect(screen.queryByText(/Hộp phân loại/i)).toBeNull();
    expect(triageSpy).not.toHaveBeenCalled();

    // Giữ đúng 4 thẻ KPI tổng hợp trong kỳ
    expect(screen.getByText('Quỹ đầu kỳ')).toBeTruthy();
    expect(screen.getByText('Tổng thu trong kỳ')).toBeTruthy();
    expect(screen.getByText('Tổng chi trong kỳ')).toBeTruthy();
    expect(screen.getByText('Tồn quỹ cuối kỳ')).toBeTruthy();

    // Nút Tìm kiếm và Đặt lại trên thanh lọc chỉ hiển thị icon
    const searchBtn = screen.getByRole('button', { name: 'Tìm kiếm' });
    const resetBtn = screen.getByRole('button', { name: 'Đặt lại' });
    expect(searchBtn.textContent?.trim()).toBe('');
    expect(resetBtn.textContent?.trim()).toBe('');

    // Mở dropdown Quỹ tùy biến và chọn Ngân hàng sẽ gọi lại API với fundType = 'BANK' (không truyền mảng accounts thừa)
    fireEvent.click(screen.getByRole('combobox', { name: 'Quỹ' }));
    fireEvent.click(screen.getByRole('option', { name: 'Ngân hàng' }));
    await waitFor(() =>
      expect(txSpy).toHaveBeenCalledWith(
        expect.objectContaining({ fundType: 'BANK' }),
        1,
        10
      )
    );

    // Mở Chi tiết phiếu thu chi từ nút "Chi tiết" (kiểm tra hiển thị Người lập phiếu)
    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết giao dịch' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Chi tiết giao dịch PC-2026-01/i)).toBeTruthy();
    expect(screen.getByText('Người lập phiếu')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng chi tiết' }));

    // Khi đang lọc Ngân hàng, bấm Lập phiếu chi mở thẳng dialog cho Ngân hàng
    fireEvent.click(screen.getByRole('button', { name: /Lập phiếu chi/i }));
    expect(screen.getByRole('heading', { name: 'Lập phiếu chi' })).toBeTruthy();
  });

  it('chuyển trang chỉ gọi lại getTransactions, không gọi thừa getCashAccounts và getSummaryKPI', async () => {
    const accountsSpy = vi.spyOn(cashbookService, 'getCashAccounts').mockResolvedValue([]);
    const summarySpy = vi.spyOn(cashbookService, 'getSummaryKPI').mockResolvedValue({
      totalOpeningBalance: 10_000_000,
      totalReceipts: 2_000_000,
      totalPayments: 500_000,
      totalClosingBalance: 11_500_000,
      totalCashInDrawers: 0,
      totalBankDeposits: 0,
      totalSafeDepositBalance: 11_500_000,
    });
    const txSpy = vi.spyOn(cashbookService, 'getTransactions').mockResolvedValue({
      items: [
        {
          id: 'tx-page-1',
          transactionCode: 'PT-PAGE-01',
          accountId: 'safe-1',
          accountName: 'Két sắt CN1',
          branchId: 'br-1',
          transactionType: 'RECEIPT',
          category: 'Thu bán hàng ngoài POS',
          amount: 200_000,
          balanceAfter: 11_500_000,
          counterpartyType: 'CUSTOMER',
          counterpartyName: 'Khách lẻ',
          description: 'Trang 1',
          referenceDocType: 'MANUAL',
          taxTreatment: 'TaxableRevenue',
          isAutomated: false,
          createdBy: 'Nguyễn Văn A',
          createdAt: new Date().toISOString(),
        },
      ],
      totalItems: 25,
    });

    render(
      <MemoryRouter>
        <CashbookPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('PT-PAGE-01')).toBeTruthy());
    expect(accountsSpy).toHaveBeenCalledTimes(1);
    expect(summarySpy).toHaveBeenCalledTimes(1);
    expect(txSpy).toHaveBeenCalledTimes(1);

    // Bấm sang trang 2: chỉ gọi lại getTransactions(filter, 2, 10)
    fireEvent.click(screen.getByRole('button', { name: /Sau/i }));

    await waitFor(() =>
      expect(txSpy).toHaveBeenCalledWith(expect.any(Object), 2, 10)
    );
    expect(accountsSpy).toHaveBeenCalledTimes(1);
    expect(summarySpy).toHaveBeenCalledTimes(1);
  });

  it('hiển thị đúng thông báo lỗi vietnameseMessage từ Backend thay vì nuốt lỗi chung chung', async () => {
    vi.spyOn(cashbookService, 'getCashAccounts').mockResolvedValue([]);
    vi.spyOn(cashbookService, 'getSummaryKPI').mockResolvedValue({
      totalOpeningBalance: 0,
      totalReceipts: 0,
      totalPayments: 0,
      totalClosingBalance: 0,
      totalCashInDrawers: 0,
      totalBankDeposits: 0,
      totalSafeDepositBalance: 0,
    });
    const enhancedErr = Object.assign(new Error('Request failed'), {
      vietnameseMessage: 'Bạn không có quyền truy cập sổ quỹ chi nhánh này.',
    });
    vi.spyOn(cashbookService, 'getTransactions').mockRejectedValue(enhancedErr);

    render(
      <MemoryRouter>
        <CashbookPage />
      </MemoryRouter>
    );

    await waitFor(() =>
      expect(
        screen.getByText('Bạn không có quyền truy cập sổ quỹ chi nhánh này.')
      ).toBeTruthy()
    );
  });

  it('nút Xuất Excel gọi getAllTransactionsForExport để xuất toàn bộ dữ liệu theo bộ lọc', async () => {
    vi.spyOn(cashbookService, 'getCashAccounts').mockResolvedValue([]);
    vi.spyOn(cashbookService, 'getSummaryKPI').mockResolvedValue({
      totalOpeningBalance: 0,
      totalReceipts: 0,
      totalPayments: 0,
      totalClosingBalance: 0,
      totalCashInDrawers: 0,
      totalBankDeposits: 0,
      totalSafeDepositBalance: 0,
    });
    vi.spyOn(cashbookService, 'getTransactions').mockResolvedValue({
      items: [],
      totalItems: 0,
    });
    const exportSpy = vi.spyOn(cashbookService, 'getAllTransactionsForExport').mockResolvedValue([
      {
        id: 'tx-exp-1',
        transactionCode: 'PT-EXP-01',
        accountId: 'safe-1',
        accountName: 'Két sắt CN1',
        branchId: 'br-1',
        transactionType: 'RECEIPT',
        category: 'Chủ nạp thêm vốn',
        amount: 5_000_000,
        balanceAfter: 5_000_000,
        counterpartyType: 'INTERNAL',
        counterpartyName: 'Chủ tiệm',
        description: 'Nạp vốn',
        referenceDocType: 'MANUAL',
        isAutomated: false,
        createdBy: 'Nguyễn Văn Chủ',
        createdAt: new Date().toISOString(),
      },
    ]);
    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(
      <MemoryRouter>
        <CashbookPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Xuất Excel')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Xuất Excel/i }));

    await waitFor(() => expect(exportSpy).toHaveBeenCalledTimes(1));
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledTimes(1);
  });
});
