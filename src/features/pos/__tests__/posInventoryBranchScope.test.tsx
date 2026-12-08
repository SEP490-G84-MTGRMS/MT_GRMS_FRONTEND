import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PosInventoryLookupModal } from '../components/modals/PosInventoryLookupModal';
import { httpClient } from '../../../api/httpClient';
import type { Product } from '../types/pos.types';

vi.mock('../../../api/httpClient', () => ({ httpClient: { get: vi.fn() } }));

const product: Product = {
  id: 'product-1',
  sku: 'SKU-1',
  barcode: '123',
  name: 'Hàng tại chi nhánh',
  category: 'Food',
  baseUnit: 'Chai',
  basePrice: 10000,
  costPrice: 5000,
  quantityOnHand: 999,
  hasBatches: true,
};
const otherProduct: Product = {
  id: 'product-2',
  sku: 'SKU-2',
  barcode: '456',
  name: 'Sản phẩm khác',
  category: 'Food',
  baseUnit: 'Hộp',
  basePrice: 20000,
  costPrice: 10000,
  quantityOnHand: 12,
  hasBatches: true,
};
const nonBatchProduct: Product = {
  id: 'product-nobatch',
  sku: 'SKU-NB',
  barcode: '789',
  name: 'Nước mắm không theo lô',
  category: 'Gia vị',
  baseUnit: 'Chai',
  basePrice: 25000,
  costPrice: 18000,
  quantityOnHand: 30,
  hasBatches: false,
};
const response = (code: string) => ({
  data: {
    data: [
      {
        batchId: code,
        batchCode: code,
        mfgDate: '2029-01-01',
        expiryDate: '2030-01-01',
        daysLeft: 100,
        quantityOnHand: 20,
        reservedQty: 3,
        availableQty: 17,
        status: 'Normal',
      },
    ],
  },
});
const props = {
  isOpen: true,
  onClose: vi.fn(),
  currentBranchId: 'branch-a',
  products: [product, otherProduct],
};

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const scanProductBarcode = (value = '123') => {
  const input = screen.getByLabelText('Tìm sản phẩm');
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: 'Enter' });
};

describe('POS inventory branch scope', () => {
  it('loads sample batches for available products when opened without a selected product', async () => {
    vi.mocked(httpClient.get).mockResolvedValue(response('LOT-SAMPLE'));
    render(<PosInventoryLookupModal {...props} />);
    await waitFor(() => expect(httpClient.get).toHaveBeenCalled());
    expect(screen.getByRole('table', { name: 'Danh sách lô mẫu' })).toBeTruthy();
  });

  it('shows POS search dropdown when typing name and selects clicked product', async () => {
    vi.mocked(httpClient.get).mockResolvedValue(response('LOT-DROPDOWN'));
    render(<PosInventoryLookupModal {...props} />);
    const input = screen.getByLabelText('Tìm sản phẩm');
    fireEvent.change(input, { target: { value: 'chi nhánh' } });
    const items = await screen.findAllByText('Hàng tại chi nhánh');
    fireEvent.click(items[0]);
    await waitFor(() => {
      expect(screen.getByText(/Đang xem lô của:/)).toBeTruthy();
      expect(screen.getByText('LOT-DROPDOWN')).toBeTruthy();
    });
  });

  it('loads actual batches for the selected product and branch', async () => {
    vi.mocked(httpClient.get).mockResolvedValue(response('LOT-A'));
    render(<PosInventoryLookupModal {...props} lockedProduct={product} />);
    await screen.findByText('LOT-A');
    expect(httpClient.get).toHaveBeenCalledWith(
      '/inventory/product-1/batches',
      expect.objectContaining({ params: { branchId: 'branch-a' } })
    );
    expect(screen.queryByText(/An Nhiên Mart/)).toBeNull();
    expect(screen.getByText('17 Chai')).toBeTruthy();
    expect(screen.queryByText('999 Chai')).toBeNull();
  });

  it('renders multiple lots sorted in FEFO order', async () => {
    vi.mocked(httpClient.get).mockResolvedValue({
      data: {
        data: [
          {
            ...response('LOT-LATE').data.data[0],
            batchId: 'late',
            batchCode: 'LOT-LATE',
            expiryDate: '2030-06-01',
            availableQty: 8,
          },
          {
            ...response('LOT-EARLY').data.data[0],
            batchId: 'early',
            batchCode: 'LOT-EARLY',
            expiryDate: '2030-01-01',
            availableQty: 17,
          },
        ],
      },
    });
    render(<PosInventoryLookupModal {...props} lockedProduct={product} />);
    const table = await screen.findByRole('table');
    expect(table.textContent).toContain('LOT-EARLY');
    expect(table.textContent).toContain('LOT-LATE');
    expect(screen.getByText('17 Chai')).toBeTruthy();
    expect(screen.getByText('8 Chai')).toBeTruthy();
    expect(table.textContent?.indexOf('LOT-EARLY')).toBeLessThan(
      table.textContent?.indexOf('LOT-LATE') ?? 0
    );
  });

  it('ignores the previous branch response after switching branches', async () => {
    let resolveOld!: (value: ReturnType<typeof response>) => void;
    vi.mocked(httpClient.get).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        })
    );
    vi.mocked(httpClient.get).mockResolvedValueOnce(response('LOT-B'));
    const view = render(<PosInventoryLookupModal {...props} lockedProduct={product} />);
    await waitFor(() => expect(httpClient.get).toHaveBeenCalledTimes(1));
    view.rerender(
      <PosInventoryLookupModal
        {...props}
        lockedProduct={product}
        currentBranchId="branch-b"
      />
    );
    await screen.findByText('LOT-B');
    await act(async () => {
      resolveOld(response('STALE-LOT-A'));
    });
    expect(screen.queryByText('STALE-LOT-A')).toBeNull();
    expect(screen.getByText('LOT-B')).toBeTruthy();
  });

  it('shows a load error instead of creating sample batches', async () => {
    vi.mocked(httpClient.get).mockRejectedValue(new Error('offline'));
    render(<PosInventoryLookupModal {...props} lockedProduct={product} />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText(/BATCH-AN|LÔ-FEFO/)).toBeNull();
  });

  it('passes active FEFO discount on auto-FEFO add', async () => {
    vi.mocked(httpClient.get).mockResolvedValue({
      data: {
        data: [
          {
            batchId: 'b-fefo',
            batchCode: 'BATCH-FEFO-50',
            mfgDate: null,
            expiryDate: '2030-01-01',
            daysLeft: 3,
            quantityOnHand: 10,
            reservedQty: 0,
            availableQty: 10,
            status: 'Critical',
            fefoDiscountPercent: 50,
            isFefoDiscountActive: true,
          },
        ],
      },
    });
    const onSelectBatchToCart = vi.fn();
    render(
      <PosInventoryLookupModal
        {...props}
        products={[product]}
        onSelectBatchToCart={onSelectBatchToCart}
      />
    );
    scanProductBarcode('123');
    await screen.findByText('BATCH-FEFO-50');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm tự động FEFO' }));
    expect(onSelectBatchToCart).toHaveBeenCalledWith(product, undefined, undefined, undefined, 50);
  });

  it('does not fetch or show batch selection for non-batch products', async () => {
    const onSelectBatchToCart = vi.fn();
    render(
      <PosInventoryLookupModal
        {...props}
        products={[nonBatchProduct]}
        onSelectBatchToCart={onSelectBatchToCart}
      />
    );

    // Mở mặc định: không gọi /batches cho sản phẩm không theo lô
    expect(httpClient.get).not.toHaveBeenCalled();

    // Tìm sản phẩm không theo lô -> hiển thị tồn kho, không có chọn lô / Thêm tự động FEFO
    scanProductBarcode('789');
    expect(await screen.findByText('Sản phẩm không quản lý theo lô / hạn sử dụng')).toBeTruthy();
    expect(screen.getByText('30 Chai')).toBeTruthy();
    expect(httpClient.get).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Chọn lô' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Thêm tự động FEFO' })).toBeNull();

    // Bấm "Thêm vào đơn" -> thêm trực tiếp không gắn mã lô
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào đơn' }));
    expect(onSelectBatchToCart).toHaveBeenCalledWith(nonBatchProduct);
  });
});
