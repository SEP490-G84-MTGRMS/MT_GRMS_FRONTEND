import { afterEach, describe, expect, it, vi } from 'vitest';
import { financeHttpClient } from '../../../api/financeHttpClient';
import { cashbookService } from '../services/cashbookService';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Sổ quỹ dùng dữ liệu từ API', () => {
  it('giữ kết quả rỗng từ API dù trình duyệt còn dữ liệu cũ', async () => {
    localStorage.setItem('mtgrms_cashbook_transactions', JSON.stringify([{ id: 'old' }]));
    const get = vi.spyOn(financeHttpClient, 'get').mockResolvedValue({ data: { data: [], totalItems: 0 } });

    await expect(cashbookService.getTransactions()).resolves.toEqual({ items: [], totalItems: 0 });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('gửi ngày và trạng thái để backend lọc trước khi phân trang', async () => {
    const get = vi.spyOn(financeHttpClient, 'get').mockResolvedValue({ data: { data: [], totalItems: 28 } });

    const result = await cashbookService.getTransactions({
      startDate: '2026-11-20', endDate: '2026-11-24', status: 'VOIDED',
    }, 2, 10);

    expect(get).toHaveBeenCalledWith('/cashbook/entries', { params: {
      page: 2, pageSize: 10, status: 'VOIDED',
      fromDate: '2026-11-20T00:00:00+07:00', toDate: '2026-11-24T23:59:59.999999+07:00',
    } });
    expect(result.totalItems).toBe(28);
  });

  it('chuyển tiếp lỗi khi tải sổ hoặc tải tổng hợp', async () => {
    const failure = new Error('API unavailable');
    vi.spyOn(financeHttpClient, 'get').mockRejectedValue(failure);

    await expect(cashbookService.getTransactions()).rejects.toBe(failure);
    await expect(cashbookService.getSummaryKPI()).rejects.toBe(failure);
  });

  it('chuyển tiếp lỗi chuyển quỹ và gạch bỏ, không ghi dữ liệu cục bộ', async () => {
    const failure = new Error('Backend rejected transaction');
    vi.spyOn(financeHttpClient, 'post').mockRejectedValue(failure);

    await expect(cashbookService.transferFunds({
      fromAccountId: 'from', toAccountId: 'to', amount: 5000, note: 'Chuyển quỹ',
    })).rejects.toBe(failure);
    await expect(cashbookService.voidTransaction('entry', 'Sai chứng từ')).rejects.toBe(failure);
    expect(localStorage.length).toBe(0);
  });

  it('giữ dấu âm cho bút toán ADJUSTMENT Payment và dương cho ADJUSTMENT Receipt', async () => {
    vi.spyOn(financeHttpClient, 'get').mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'adj-pay', entryCode: 'CB-ADJ-1', accountId: 'acc-1', accountType: 'Till',
            entryType: 'Payment', amount: 150000, balanceAfter: 850000, sourceType: 'ADJUSTMENT',
            referenceCode: 'ADJ-1', auditHash: 'H1', description: 'Thiếu quỹ kiểm kê', occurredAtUtc: '2026-11-24T10:00:00Z',
          },
          {
            id: 'adj-rec', entryCode: 'CB-ADJ-2', accountId: 'acc-1', accountType: 'Till',
            entryType: 'Receipt', amount: 50000, balanceAfter: 900000, sourceType: 'ADJUSTMENT',
            referenceCode: 'ADJ-2', auditHash: 'H2', description: 'Thừa quỹ kiểm kê', occurredAtUtc: '2026-11-24T11:00:00Z',
          },
        ],
        totalItems: 2,
      },
    });

    const result = await cashbookService.getTransactions({}, 1, 10, [
      { id: 'acc-1', branchId: 'b-1', branchName: 'CN1', accountName: 'Két 1', accountType: 'CASH', currentBalance: 900000, initialBalance: 0, isActive: true, currency: 'VND' },
    ]);
    expect(result.items[0].transactionType).toBe('ADJUSTMENT');
    expect(result.items[0].amount).toBe(-150000);
    expect(result.items[1].transactionType).toBe('ADJUSTMENT');
    expect(result.items[1].amount).toBe(50000);
  });

  it('dùng thẳng accountName và createdByName từ Backend, không gọi thêm /accounts và không đoán nghiệp vụ qua description', async () => {
    const get = vi.spyOn(financeHttpClient, 'get').mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'entry-1',
            entryCode: 'PT-2026-99',
            accountId: 'safe-1',
            accountType: 'Safe',
            accountName: 'Két sắt Chi nhánh Quận 1',
            entryType: 'Receipt',
            amount: 500_000,
            balanceAfter: 5_500_000,
            sourceType: 'MANUAL',
            referenceCode: 'PT-99',
            category: 'Thu nhập khác',
            categoryCode: 'OTHER_INCOME',
            description: 'Ghi chú: không phải Thu nợ khách hàng',
            occurredAtUtc: '2026-12-04T08:00:00Z',
            createdByName: 'Nguyễn Văn Quản Lý',
          },
        ],
        totalItems: 1,
      },
    });

    const result = await cashbookService.getTransactions({}, 1, 10);

    // Chỉ gọi đúng 1 API /cashbook/entries, không gọi phụ /cashbook/accounts để tự nối Map
    expect(get).toHaveBeenCalledTimes(1);
    expect(result.items[0].accountName).toBe('Két sắt Chi nhánh Quận 1');
    expect(result.items[0].createdBy).toBe('Nguyễn Văn Quản Lý');
    // Không còn suy đoán sai thành CRM_DEBT chỉ vì description chứa chữ "Thu nợ"
    expect(result.items[0].sourceModuleName).toBe('MANUAL');
    expect(result.items[0].category).toBe('Thu nhập khác');
  });

  it('getAllTransactionsForExport tải đủ tất cả các trang 500 bản ghi khớp bộ lọc hiện tại', async () => {
    const makeBatch = (startIdx: number, count: number) =>
      Array.from({ length: count }, (_, idx) => ({
        id: `tx-${startIdx + idx}`,
        entryCode: `PT-${startIdx + idx}`,
        accountId: 'safe-1',
        accountType: 'Safe',
        accountName: 'Két sắt CN1',
        entryType: 'Receipt',
        amount: 100_000,
        balanceAfter: 1_000_000,
        sourceType: 'MANUAL',
        referenceCode: `REF-${startIdx + idx}`,
        description: 'Thu bán hàng',
        occurredAtUtc: '2026-12-04T08:00:00Z',
      }));

    const get = vi
      .spyOn(financeHttpClient, 'get')
      .mockResolvedValueOnce({ data: { data: makeBatch(1, 500), totalItems: 620 } })
      .mockResolvedValueOnce({ data: { data: makeBatch(501, 120), totalItems: 620 } });

    const allItems = await cashbookService.getAllTransactionsForExport({ fundType: 'SAFE' });

    expect(get).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenNthCalledWith(1, '/cashbook/entries', {
      params: { page: 1, pageSize: 500, fundType: 'SAFE' },
    });
    expect(get).toHaveBeenNthCalledWith(2, '/cashbook/entries', {
      params: { page: 2, pageSize: 500, fundType: 'SAFE' },
    });
    expect(allItems).toHaveLength(620);
  });
});
