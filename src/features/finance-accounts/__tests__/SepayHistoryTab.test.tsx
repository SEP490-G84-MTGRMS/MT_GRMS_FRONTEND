import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SepayHistoryTab } from '../components/SepayHistoryTab';
import { financeAccountsApi } from '../api/financeAccountsApi';

vi.mock('../api/financeAccountsApi', () => ({
  financeAccountsApi: {
    getSepayTransactions: vi.fn(),
  },
}));

describe('SepayHistoryTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('gửi keyword xuống API SQL khi tìm kiếm và hiển thị đúng danh sách + link sang Sổ quỹ', async () => {
    const onNavigateCashbook = vi.fn();
    vi.mocked(financeAccountsApi.getSepayTransactions).mockResolvedValue({
      items: [
        {
          id: 'tx-1',
          orderId: 'order-1',
          orderCode: 'HD20260001',
          branchId: 'branch-1',
          branchName: 'Chi nhánh 1',
          financeAccountId: 'bank-1',
          accountName: 'MBBank Quầy 1',
          accountNumber: '0123456789',
          accountHolderName: 'NGUYEN VAN A',
          accountBranchId: 'branch-1',
          accountBranchName: 'Chi nhánh 1',
          bankName: 'MBBank',
          bankCode: 'MB',
          bankTransactionId: 'FT26001',
          transactionDate: '2026-12-07T04:00:00Z',
          amountIn: 250_000,
          transactionContent: 'THANH TOAN HD20260001',
          gateway: 'MBBank',
          verifiedBySepayApi: true,
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 9,
    });

    render(
      <SepayHistoryTab
        activeBranchId=""
        activeBranchName="Toàn hệ thống"
        banks={[]}
        branches={[]}
        onNavigateCashbook={onNavigateCashbook}
      />
    );

    expect(await screen.findByText('FT26001')).toBeTruthy();
    expect(screen.getByText('HD20260001')).toBeTruthy();

    const searchInput = screen.getByPlaceholderText(/Tìm mã GD, mã đơn/i);
    fireEvent.change(searchInput, { target: { value: 'HD20260001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

    await waitFor(() => {
      expect(financeAccountsApi.getSepayTransactions).toHaveBeenCalledWith(
        expect.objectContaining({ keyword: 'HD20260001', page: 1 })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Mở Sổ quỹ/i }));
    expect(onNavigateCashbook).toHaveBeenCalledTimes(1);
  });

  it('hiển thị thông báo lỗi thật từ BE kèm nút Thử lại khi API lỗi', async () => {
    vi.mocked(financeAccountsApi.getSepayTransactions)
      .mockRejectedValueOnce({ vietnameseMessage: 'Máy chủ đang bận, vui lòng thử lại.' })
      .mockResolvedValueOnce({ items: [], totalCount: 0, page: 1, pageSize: 9 });

    render(
      <SepayHistoryTab
        activeBranchId=""
        activeBranchName="Toàn hệ thống"
        banks={[]}
        branches={[]}
        onNavigateCashbook={vi.fn()}
      />
    );

    expect(await screen.findByText('Máy chủ đang bận, vui lòng thử lại.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    await waitFor(() => {
      expect(financeAccountsApi.getSepayTransactions).toHaveBeenCalledTimes(2);
    });
  });
});
