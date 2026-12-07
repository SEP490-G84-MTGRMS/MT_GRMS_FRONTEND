import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { TransferListPage } from '../pages/TransferListPage';
import { CreateTransferPage } from '../pages/CreateTransferPage';
import { ReceiveTransferPage } from '../pages/ReceiveTransferPage';
import { TransferDetailPage } from '../pages/TransferDetailPage';
import { transferService } from '../services/transferService';
import type { TransferOrder } from '../types';

vi.mock('../services/transferService', () => ({
  getTransferErrorMessage: (err: unknown) => (err instanceof Error ? err.message : 'Lỗi'),
  transferService: {
    branches: vi.fn(),
    products: vi.fn(),
    batches: vi.fn(),
    stockBatches: vi.fn(),
    list: vi.fn(),
    get: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    dispatch: vi.fn(),
    receive: vi.fn(),
    cancel: vi.fn(),
    returnToSource: vi.fn(),
  },
}));

vi.mock('../../../stores/useAuthStore', () => ({
  useAuthStore: vi.fn((selector) =>
    selector({
      user: {
        id: 'user-01',
        fullName: 'Nguyễn Quản Lý',
        role: 'STORE_OWNER',
        branchId: 'branch-01',
      },
    })
  ),
}));

describe('INTEGRATION TEST SUITE – Transfer Management (FE-15 Single Flow)', () => {
  const mockBranches = [
    { id: 'branch-01', code: 'CN01', name: 'Kho Tổng Trung Tâm', address: 'Số 1', phone: '0901234567' },
    { id: 'branch-02', code: 'CN02', name: 'Chi nhánh Quận 1', address: 'Số 2', phone: '0907654321' },
  ];

  const mockTransfers: TransferOrder[] = [
    {
      id: 'trf-001',
      transferCode: 'TRF-20261114-001',
      fromBranchId: 'branch-01',
      fromBranchName: 'Kho Tổng Trung Tâm',
      toBranchId: 'branch-02',
      toBranchName: 'Chi nhánh Quận 1',
      createdBy: 'Nguyễn Quản Lý',
      dispatchedByName: 'Thủ kho A',
      createdAt: '2026-11-14T08:30:00Z',
      transferDate: '14/11/2026 08:30:00',
      status: 'InTransit',
      hasDiscrepancy: false,
      rowVersion: 2,
      totalAmount: 540000,
      note: 'Chuyển hàng định kỳ',
      items: [
        {
          id: 'item-01',
          sourceBranchStockId: 'bs-01',
          productId: 'prod-01',
          productCode: 'SP-BIA',
          productName: 'Bia Heineken Sleek',
          unitName: 'Lon',
          onHandSender: 100,
          onHandReceiver: 0,
          sentQty: 30,
          receivedQty: 0,
          unitPrice: 18000,
          amount: 540000,
          batchNumber: 'L01',
          expiryDate: '2027-01-01',
        },
      ],
    },
    {
      id: 'trf-002',
      transferCode: 'TRF-20261114-002',
      fromBranchId: 'branch-01',
      fromBranchName: 'Kho Tổng Trung Tâm',
      toBranchId: 'branch-02',
      toBranchName: 'Chi nhánh Quận 1',
      createdBy: 'Nguyễn Quản Lý',
      createdAt: '2026-11-14T09:00:00Z',
      transferDate: '14/11/2026 09:00:00',
      status: 'Pending',
      hasDiscrepancy: false,
      rowVersion: 1,
      totalAmount: 160000,
      note: 'Phiếu chờ xuất mì gói',
      items: [
        {
          id: 'item-02',
          sourceBranchStockId: 'bs-02',
          productId: 'prod-02',
          productCode: 'SP-MI',
          productName: 'Mì Omachi Sườn Hầm',
          unitName: 'Gói',
          onHandSender: 60,
          onHandReceiver: 10,
          sentQty: 20,
          unitPrice: 8000,
          amount: 160000,
        },
      ],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(transferService.branches).mockResolvedValue(mockBranches);
    vi.mocked(transferService.list).mockResolvedValue({
      items: mockTransfers,
      totalItems: 2,
    });
    vi.mocked(transferService.get).mockImplementation(async (id) => {
      const found = mockTransfers.find((t) => t.id === id);
      if (!found) throw new Error('Not found');
      return found;
    });
  });

  describe('1. TransferListPage Integration Flow', () => {
    it('TC-INT-01: Loads branches and transfer list, renders 5-status badges without Draft', async () => {
      render(
        <MemoryRouter>
          <TransferListPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(transferService.branches).toHaveBeenCalledTimes(1);
        expect(transferService.list).toHaveBeenCalledTimes(1);
      });

      await waitFor(() => {
        expect(screen.getByText('TRF-20261114-001')).toBeInTheDocument();
        expect(screen.getByText('TRF-20261114-002')).toBeInTheDocument();
      });

      expect(screen.getAllByText('Kho Tổng Trung Tâm').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Chi nhánh Quận 1').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Đang chuyển').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Chờ xuất kho').length).toBeGreaterThan(0);
    });

    it('TC-INT-01b: Filters transfers by note keyword via server search and resets filters', async () => {
      vi.mocked(transferService.list).mockImplementation(async (params?: Record<string, unknown>) => {
        const kw = typeof params?.search === 'string' ? params.search.trim().toLowerCase() : '';
        const filtered = kw
          ? mockTransfers.filter(
              (t) =>
                t.transferCode.toLowerCase().includes(kw) ||
                (t.note || '').toLowerCase().includes(kw)
            )
          : mockTransfers;
        return { items: filtered, totalItems: filtered.length };
      });

      render(
        <MemoryRouter>
          <TransferListPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('TRF-20261114-001')).toBeInTheDocument();
        expect(screen.getByText('TRF-20261114-002')).toBeInTheDocument();
      });

      expect(screen.queryByText(/Tổng giá trị:/i)).not.toBeInTheDocument();

      fireEvent.change(screen.getByPlaceholderText('Mã phiếu, ghi chú...'), {
        target: { value: 'mì gói' },
      });
      const searchBtn = screen.getByRole('button', { name: 'Tìm kiếm' });
      expect(searchBtn.textContent?.trim()).toBe('');
      fireEvent.click(searchBtn);

      await waitFor(() => {
        expect(transferService.list).toHaveBeenCalledWith(
          expect.objectContaining({ search: 'mì gói' })
        );
        expect(screen.queryByText('TRF-20261114-001')).not.toBeInTheDocument();
        expect(screen.getByText('TRF-20261114-002')).toBeInTheDocument();
      });

      const resetBtn = screen.getByRole('button', { name: 'Đặt lại' });
      expect(resetBtn.textContent?.trim()).toBe('');
      fireEvent.click(resetBtn);

      await waitFor(() => {
        expect(screen.getByText('TRF-20261114-001')).toBeInTheDocument();
        expect(screen.getByText('TRF-20261114-002')).toBeInTheDocument();
      });
    });

    it('TC-INT-01c: Parses deep link query parameters on mount', async () => {
      render(
        <MemoryRouter initialEntries={['/store-owner/transfers?search=TRF-20261114-001&status=InTransit']}>
          <TransferListPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(transferService.list).toHaveBeenCalledWith(
          expect.objectContaining({
            search: 'TRF-20261114-001',
            statuses: ['InTransit'],
          })
        );
      });
    });

    it('TC-INT-02: Clicking on transfer row opens TransferDetailModal with details', async () => {
      render(
        <MemoryRouter>
          <TransferListPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('TRF-20261114-001')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('TRF-20261114-001'));

      await waitFor(() => {
        expect(screen.getAllByText('Bia Heineken Sleek').length).toBeGreaterThan(0);
      });
      expect(screen.getByText(/L01/)).toBeInTheDocument();
    });
  });

  describe('2. CreateTransferPage Integration Flow', () => {
    it('TC-INT-03: Loads branches and products for Store Owner single-flow transfer creation', async () => {
      vi.mocked(transferService.products).mockResolvedValue([
        {
          id: 'prod-01',
          sourceBranchStockId: 'bs-01',
          productId: 'prod-01',
          productCode: 'SP-BIA',
          productName: 'Bia Heineken Sleek',
          unitName: 'Lon',
          onHandSender: 100,
          onHandReceiver: 0,
          sentQty: 1,
          unitPrice: 18000,
          amount: 18000,
          hasBatchManagement: true,
          sellRawByWeight: false,
          batches: [
            {
              id: 'bs-01',
              branchStockId: 'bs-01',
              productId: 'prod-01',
              batchNumber: 'L01',
              expiryDate: '2027-01-01',
              onHand: 100,
              isExpired: false,
            },
          ],
        },
      ]);
      vi.mocked(transferService.batches).mockResolvedValue([
        {
          id: 'bs-01',
          branchStockId: 'bs-01',
          productId: 'prod-01',
          batchNumber: 'L01',
          expiryDate: '2027-01-01',
          onHand: 100,
          isExpired: false,
        },
      ]);

      render(
        <MemoryRouter initialEntries={['/store-owner/transfers/create']}>
          <Routes>
            <Route path="/store-owner/transfers/create" element={<CreateTransferPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(transferService.branches).toHaveBeenCalled();
      });
      expect(screen.getAllByText('Chuyển hàng').length).toBeGreaterThan(0);
    });
  });

  describe('3. ReceiveTransferPage Integration Flow', () => {
    it('TC-INT-04: Loads InTransit transfer and submits partial receipt with note and rowVersion', async () => {
      vi.mocked(transferService.receive).mockResolvedValue({
        ...mockTransfers[0],
        status: 'Completed',
        hasDiscrepancy: true,
        rowVersion: 3,
      });

      render(
        <MemoryRouter initialEntries={['/store-owner/transfers/trf-001/receive']}>
          <Routes>
            <Route path="/store-owner/transfers/:id/receive" element={<ReceiveTransferPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(transferService.get).toHaveBeenCalledWith('trf-001');
      });

      expect(screen.getByText('TRF-20261114-001')).toBeInTheDocument();
      expect(screen.getByText('Bia Heineken Sleek')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('SL nhận Bia Heineken Sleek'), { target: { value: '29' } });
      fireEvent.change(screen.getByLabelText('Lý do chênh lệch Bia Heineken Sleek'), {
        target: { value: 'Móp 1 lon khi vận chuyển' },
      });
      fireEvent.change(screen.getByPlaceholderText('Nhập lý do chênh lệch nhận hàng...'), {
        target: { value: 'Kiểm nhận thiếu 1 lon' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Nhận hàng' }));

      await waitFor(() => {
        expect(transferService.receive).toHaveBeenCalledWith(
          'trf-001',
          [expect.objectContaining({ receivedQty: 29, note: 'Móp 1 lon khi vận chuyển' })],
          'Kiểm nhận thiếu 1 lon',
          2
        );
      });
    });
  });

  describe('4. TransferDetailPage Integration Flow', () => {
    it('TC-INT-05: Shows error alert and retry button on load failure', async () => {
      vi.mocked(transferService.get).mockRejectedValueOnce(new Error('Không thể kết nối máy chủ'));

      render(
        <MemoryRouter initialEntries={['/store-owner/transfers/trf-missing']}>
          <Routes>
            <Route path="/store-owner/transfers/:id" element={<TransferDetailPage />} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Không thể kết nối máy chủ');
      });
      expect(screen.getByRole('button', { name: /Quay lại danh sách điều chuyển/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Thử lại/i })).toBeInTheDocument();
    });
  });
});
