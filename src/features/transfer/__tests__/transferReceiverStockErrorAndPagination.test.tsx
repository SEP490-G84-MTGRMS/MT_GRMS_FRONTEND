import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TransferCreateItemsTable } from '../components/TransferCreateItemsTable';
import { transferService } from '../services/transferService';
import { httpClient } from '../../../api/httpClient';
import type { TransferItem } from '../types';

vi.mock('../../../api/httpClient', () => ({
  httpClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Transfer - receiver stock error display and >500 products pagination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays error state instead of fake 0 when receiver branch stock fails to load', () => {
    const sampleItem: TransferItem = {
      id: 'prod-1',
      sourceBranchStockId: 'bs-1',
      productId: 'prod-1',
      productCode: 'SP001',
      productName: 'Sữa tươi',
      unitName: 'Hộp',
      baseUnitName: 'Hộp',
      conversionRate: 1,
      units: [{ unitName: 'Hộp', conversionRate: 1, isBaseUnit: true }],
      onHandSender: 25,
      onHandReceiver: 0,
      sentQty: 2,
      unitPrice: 10000,
      amount: 20000,
      hasBatchManagement: false,
      sellRawByWeight: false,
      batches: [],
    };

    render(
      <TransferCreateItemsTable
        items={[sampleItem]}
        receiverStockMap={null}
        receiverStockError="Mất kết nối máy chủ"
        totalQty={2}
        totalAmount={20000}
        getItemMaxAvailable={() => 25}
        onRemoveItem={vi.fn()}
        onOpenBatchModal={vi.fn()}
        onChangeUnit={vi.fn()}
        onUpdateQty={vi.fn()}
      />
    );

    expect(screen.getByText('Lỗi tải')).toBeTruthy();
  });

  it('fetches subsequent pages when active branch catalog exceeds 500 items', async () => {
    const page1Items = Array.from({ length: 500 }, (_, idx) => ({
      productId: `p-${idx + 1}`,
      sku: `SP-${idx + 1}`,
      name: `Sản phẩm ${idx + 1}`,
      currentStock: 10,
      baseUnit: 'Cái',
      costPrice: 1000,
    }));
    const page2Items = [
      {
        productId: 'p-501',
        sku: 'SP-501',
        name: 'Sản phẩm trang 2',
        currentStock: 5,
        baseUnit: 'Cái',
        costPrice: 2000,
      },
    ];

    vi.mocked(httpClient.get)
      .mockResolvedValueOnce({ data: { data: { items: page1Items, totalCount: 501, totalPages: 2 } } } as never)
      .mockResolvedValueOnce({ data: { data: { items: page2Items, totalCount: 501, totalPages: 2 } } } as never);

    const loaded = await transferService.products('branch-1');
    expect(loaded).toHaveLength(501);
    expect(loaded[500].productCode).toBe('SP-501');
    expect(httpClient.get).toHaveBeenCalledTimes(2);
  });
});
