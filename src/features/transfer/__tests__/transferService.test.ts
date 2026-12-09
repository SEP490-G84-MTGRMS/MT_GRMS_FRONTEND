import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  transferService,
  toIsoDate,
  mapTransfer,
  getTransferErrorMessage,
  type ApiTransfer,
} from '../services/transferService';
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

describe('transferService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('helper: toIsoDate', () => {
    it('converts dd/MM/yyyy to UTC ISO string', () => {
      expect(toIsoDate('25/12/2026')).toBe('2026-12-25T00:00:00Z');
      expect(toIsoDate('01/01/2025')).toBe('2025-01-01T00:00:00Z');
    });

    it('parses valid ISO dates', () => {
      const iso = toIsoDate('2026-05-20');
      expect(iso).toBeDefined();
      expect(iso).toContain('2026-05-20');
    });

    it('returns undefined for empty or invalid strings', () => {
      expect(toIsoDate(undefined)).toBeUndefined();
      expect(toIsoDate('')).toBeUndefined();
      expect(toIsoDate('invalid-date-string')).toBeUndefined();
    });
  });

  describe('helper: getTransferErrorMessage', () => {
    it('extracts message from API error body', () => {
      expect(
        getTransferErrorMessage({
          response: { data: { success: false, message: 'Tồn kho khả dụng không đủ.' } },
        })
      ).toBe('Tồn kho khả dụng không đủ.');
    });

    it('reads ASP.NET validation errors and falls back to Error.message', () => {
      expect(
        getTransferErrorMessage({
          response: { data: { errors: { Items: ['Lô hàng không còn tồn tại.'] } } },
        })
      ).toBe('Lô hàng không còn tồn tại.');
      expect(getTransferErrorMessage(new Error('Network Error'))).toBe('Network Error');
    });
  });

  describe('helper: mapTransfer', () => {
    const rawDto: ApiTransfer = {
      id: 'trf-001',
      transferCode: 'TRF2026111301',
      fromBranchId: 'branch-1',
      fromBranchName: 'Chi nhánh Quận 1',
      toBranchId: 'branch-2',
      toBranchName: 'Chi nhánh Quận 3',
      status: 'InTransit',
      hasDiscrepancy: false,
      rowVersion: 2,
      createdBy: 'owner-1',
      createdByName: 'Admin',
      createdAt: '2026-11-13T10:00:00Z',
      dispatchedBy: 'staff-1',
      dispatchedByName: 'Nhân viên xuất',
      dispatchedAt: '2026-11-13T11:00:00Z',
      receivedBy: null,
      receivedByName: null,
      completedAt: null,
      totalAmount: 1500000,
      note: 'Giao hàng hỏa tốc',
      items: [
        {
          id: 'detail-01',
          sourceBranchStockId: 'bs-src-01',
          destinationBranchStockId: null,
          productId: 'prod-01',
          productCode: 'SP001',
          productName: 'Sữa tươi Vinamilk',
          unit: 'Hộp',
          batchCode: 'LOT-2026-A',
          expiryDate: '2027-01-01',
          sentQuantity: 10,
          receivedQuantity: 0,
          unitCost: 150000,
          lineAmount: 1500000,
          note: null,
        },
      ],
    };

    it('maps all 5 flat backend statuses accurately', () => {
      expect(mapTransfer({ ...rawDto, status: 'Pending' }).status).toBe('Pending');
      expect(mapTransfer({ ...rawDto, status: 'InTransit' }).status).toBe('InTransit');
      expect(mapTransfer({ ...rawDto, status: 'Completed', completedAt: '2026-11-13T14:30:00Z' }).status).toBe('Completed');
      expect(mapTransfer({ ...rawDto, status: 'Cancelled' }).status).toBe('Cancelled');
      expect(mapTransfer({ ...rawDto, status: 'Returned' }).status).toBe('Returned');
    });

    it('maps header, actor traceability, rowVersion, and line items', () => {
      const mapped = mapTransfer({
        ...rawDto,
        status: 'Completed',
        receivedBy: 'staff-2',
        receivedByName: 'Nhân viên nhận',
        completedAt: '2026-11-13T14:30:00Z',
      });

      expect(mapped.id).toBe('trf-001');
      expect(mapped.transferCode).toBe('TRF2026111301');
      expect(mapped.createdBy).toBe('Admin');
      expect(mapped.dispatchedByName).toBe('Nhân viên xuất');
      expect(mapped.receivedByName).toBe('Nhân viên nhận');
      expect(mapped.rowVersion).toBe(2);
      expect(mapped.totalAmount).toBe(1500000);
      expect(mapped.receiveDate).toBeDefined();
      expect(mapped.items).toHaveLength(1);
      expect(mapped.items[0]).toEqual({
        id: 'detail-01',
        sourceBranchStockId: 'bs-src-01',
        destinationBranchStockId: undefined,
        productId: 'prod-01',
        productCode: 'SP001',
        productName: 'Sữa tươi Vinamilk',
        unitName: 'Hộp',
        onHandSender: 0,
        onHandReceiver: 0,
        sentQty: 10,
        receivedQty: 0,
        unitPrice: 150000,
        amount: 1500000,
        batchNumber: 'LOT-2026-A',
        expiryDate: '2027-01-01',
        note: undefined,
      });
    });

    it('handles missing items array safely', () => {
      const mapped = mapTransfer({ ...rawDto, items: undefined as unknown as ApiTransfer['items'] });
      expect(mapped.items).toEqual([]);
    });
  });

  describe('branches()', () => {
    it('calls GET /branches and maps branch items', async () => {
      vi.mocked(httpClient.get).mockResolvedValueOnce({
        data: {
          data: {
            items: [
              { id: 'b-1', branchCode: 'CN01', name: 'Chi nhánh Hà Nội', address: '123 Cầu Giấy', phone: '0901234567' },
              { id: 'b-2', code: 'CN02', name: 'Chi nhánh Đà Nẵng', address: '456 Hải Châu', phone: '0907654321' },
            ],
          },
        },
      });

      const branches = await transferService.branches();
      expect(httpClient.get).toHaveBeenCalledWith('/branches', {
        params: { pageIndex: 1, pageSize: 100, status: 'Active' },
      });
      expect(branches).toHaveLength(2);
      expect(branches[0].code).toBe('CN01');
      expect(branches[1].code).toBe('CN02');
    });
  });

  describe('products() & batches()', () => {
    it('calls GET /branches/:branchId/products and maps WAC costPrice and batches', async () => {
      vi.mocked(httpClient.get).mockResolvedValueOnce({
        data: {
          data: {
            items: [
              {
                productId: 'prod-101',
                sku: 'SKU101',
                name: 'Bánh gạo Ichi',
                baseUnit: 'Gói',
                currentStock: 45,
                costPrice: 18500,
                hasBatches: true,
                sellRawByWeight: false,
                batches: [
                  {
                    branchStockId: 'bs-01',
                    batchCode: 'BG-001',
                    expiryDate: '2027-06-01',
                    availableQuantity: 30,
                  },
                ],
              },
            ],
          },
        },
      });

      const products = await transferService.products('branch-1');
      expect(httpClient.get).toHaveBeenCalledWith('/branches/branch-1/products', {
        params: { PageIndex: 1, PageSize: 500, Status: 'Active' },
      });
      expect(products).toHaveLength(1);
      expect(products[0].unitPrice).toBe(18500);
      expect(products[0].sellRawByWeight).toBe(false);
      expect(products[0].baseUnitName).toBe('Gói');
      expect(products[0].conversionRate).toBe(1);
      expect(products[0].units).toEqual([
        { unitName: 'Gói', conversionRate: 1, isBaseUnit: true },
      ]);
      expect(products[0].batches?.[0]).toEqual({
        id: 'bs-01',
        branchStockId: 'bs-01',
        productId: 'prod-101',
        batchNumber: 'BG-001',
        expiryDate: '2027-06-01',
        onHand: 30,
        sellRawByWeight: false,
        isExpired: false,
      });
    });

    it('maps product unitPrices into sorted conversion units with base unit first', async () => {
      vi.mocked(httpClient.get).mockResolvedValueOnce({
        data: {
          data: {
            items: [
              {
                productId: 'prod-202',
                sku: 'SKU202',
                name: 'Bia Tiger',
                baseUnit: 'Lon',
                currentStock: 120,
                costPrice: 15000,
                hasBatches: false,
                unitPrices: [
                  { unitId: 'u-thung', unitName: 'Thùng', conversionRate: 24, isBaseUnit: false },
                  { unitId: 'u-lon', unitName: 'Lon', conversionRate: 1, isBaseUnit: true },
                  { unitId: 'u-loc', unitName: 'Lốc', conversionRate: 6, isBaseUnit: false },
                ],
              },
            ],
          },
        },
      });

      const products = await transferService.products('branch-1');
      expect(products).toHaveLength(1);
      expect(products[0].baseUnitName).toBe('Lon');
      expect(products[0].units).toEqual([
        { unitName: 'Lon', conversionRate: 1, isBaseUnit: true },
        { unitName: 'Lốc', conversionRate: 6, isBaseUnit: false },
        { unitName: 'Thùng', conversionRate: 24, isBaseUnit: false },
      ]);
    });

    it('calls GET /transfers/stock-batches and maps branchStockId', async () => {
      vi.mocked(httpClient.get).mockResolvedValueOnce({
        data: {
          data: [
            {
              branchStockId: 'bs-101',
              productId: 'prod-101',
              batchCode: 'L01-2026',
              expiryDate: '2027-12-31',
              availableQuantity: 50,
              sellRawByWeight: false,
            },
          ],
        },
      });

      const batches = await transferService.batches('branch-1');
      expect(httpClient.get).toHaveBeenCalledWith('/transfers/stock-batches', {
        params: { branchId: 'branch-1' },
      });
      expect(batches).toHaveLength(1);
      expect(batches[0]).toEqual({
        id: 'bs-101',
        branchStockId: 'bs-101',
        productId: 'prod-101',
        batchNumber: 'L01-2026',
        expiryDate: '2027-12-31',
        onHand: 50,
        sellRawByWeight: false,
        isExpired: false,
      });
    });
  });

  describe('list()', () => {
    it('normalizes dates and passes statuses filter', async () => {
      vi.mocked(httpClient.get).mockResolvedValueOnce({
        data: { data: { items: [], totalCount: 12 } },
      });

      const result = await transferService.list({
        statuses: ['Pending', 'InTransit'],
        fromDate: '2026-11-01',
        toDate: '2026-11-15',
        dateField: 'receive',
      });

      expect(httpClient.get).toHaveBeenCalledWith('/transfers', {
        params: {
          statuses: ['Pending', 'InTransit'],
          fromDate: '2026-11-01T00:00:00',
          toDate: '2026-11-15T00:00:00',
          dateField: 'receive',
        },
      });
      expect(result.totalItems).toBe(12);
    });
  });

  describe('create()', () => {
    const inputItems: TransferItem[] = [
      {
        id: 'temp-1',
        sourceBranchStockId: 'bs-src-01',
        productId: 'prod-01',
        productCode: 'SP01',
        productName: 'Mì Omachi',
        unitName: 'Thùng',
        onHandSender: 50,
        onHandReceiver: 10,
        sentQty: 5,
        unitPrice: 200000,
        amount: 1000000,
        batchNumber: 'LOT-OMACHI-01',
        expiryDate: '2027-12-31',
      },
    ];

    it('sends POST /transfers with sourceBranchStockId and Idempotency-Key', async () => {
      vi.mocked(httpClient.post).mockResolvedValueOnce({
        data: {
          data: {
            id: 'trf-created-1',
            transferCode: 'TRF123456',
            fromBranchId: 'branch-1',
            fromBranchName: 'Kho 1',
            toBranchId: 'branch-2',
            toBranchName: 'Kho 2',
            status: 'Pending',
            hasDiscrepancy: false,
            rowVersion: 1,
            createdByName: 'Admin',
            createdAt: '2026-11-13T12:00:00Z',
            totalAmount: 1000000,
            items: [
              {
                id: 'detail-1',
                sourceBranchStockId: 'bs-src-01',
                productId: 'prod-01',
                productCode: 'SP01',
                productName: 'Mì Omachi',
                unit: 'Thùng',
                batchCode: 'LOT-OMACHI-01',
                expiryDate: '2027-12-31T00:00:00Z',
                sentQuantity: 5,
                receivedQuantity: 0,
                unitCost: 200000,
                lineAmount: 1000000,
              },
            ],
          },
        },
      });

      const result = await transferService.create({
        fromBranchId: 'branch-1',
        toBranchId: 'branch-2',
        note: 'Chuyển hàng gấp',
        items: inputItems,
      });

      expect(httpClient.post).toHaveBeenCalledWith(
        '/transfers',
        {
          fromBranchId: 'branch-1',
          toBranchId: 'branch-2',
          note: 'Chuyển hàng gấp',
          items: [
            {
              sourceBranchStockId: 'bs-src-01',
              quantity: 5,
              unit: 'Thùng',
              note: undefined,
            },
          ],
        },
        expect.objectContaining({
          headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }),
        })
      );
      expect(result.status).toBe('Pending');
      expect(result.items[0].sourceBranchStockId).toBe('bs-src-01');
    });
  });

  describe('dispatch(), receive(), cancel(), returnToSource()', () => {
    const baseResponse: ApiTransfer = {
      id: 'trf-001',
      transferCode: 'TRF001',
      fromBranchId: 'b1',
      fromBranchName: 'Kho A',
      toBranchId: 'b2',
      toBranchName: 'Kho B',
      status: 'InTransit',
      hasDiscrepancy: false,
      rowVersion: 2,
      createdByName: 'Admin',
      createdAt: '2026-11-13T10:00:00Z',
      totalAmount: 500000,
      items: [],
    };

    it('dispatch() sends expectedRowVersion and Idempotency-Key', async () => {
      vi.mocked(httpClient.post).mockResolvedValueOnce({ data: { data: baseResponse } });

      const result = await transferService.dispatch('trf-001', 1);

      expect(httpClient.post).toHaveBeenCalledWith(
        '/transfers/trf-001/dispatch',
        { expectedRowVersion: 1 },
        expect.objectContaining({
          headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }),
        })
      );
      expect(result.status).toBe('InTransit');
    });

    it('receive() sends receivedQuantity, note fallback, and expectedRowVersion', async () => {
      vi.mocked(httpClient.put).mockResolvedValueOnce({
        data: {
          data: {
            ...baseResponse,
            status: 'Completed',
            hasDiscrepancy: true,
            rowVersion: 3,
            completedAt: '2026-11-13T15:00:00Z',
          },
        },
      });

      const items: TransferItem[] = [
        {
          id: 'detail-line-1',
          sourceBranchStockId: 'bs-src-1',
          productId: 'prod-01',
          productCode: 'SP01',
          productName: 'Nước mắm Nam Ngư',
          unitName: 'Chai',
          onHandSender: 20,
          onHandReceiver: 10,
          sentQty: 10,
          receivedQty: 9,
          unitPrice: 35000,
          amount: 315000,
        },
      ];

      const result = await transferService.receive('trf-001', items, 'Vỡ 1 chai khi vận chuyển', 2);

      expect(httpClient.put).toHaveBeenCalledWith(
        '/transfers/trf-001/receive',
        {
          expectedRowVersion: 2,
          note: 'Vỡ 1 chai khi vận chuyển',
          items: [
            {
              detailId: 'detail-line-1',
              receivedQuantity: 9,
              note: 'Vỡ 1 chai khi vận chuyển',
            },
          ],
        },
        expect.objectContaining({
          headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }),
        })
      );
      expect(result.status).toBe('Completed');
      expect(result.hasDiscrepancy).toBe(true);
    });

    it('cancel() sends reason and expectedRowVersion', async () => {
      vi.mocked(httpClient.post).mockResolvedValueOnce({
        data: { data: { ...baseResponse, status: 'Cancelled', note: 'Đổi kế hoạch' } },
      });

      const result = await transferService.cancel('trf-001', 'Đổi kế hoạch', 1);

      expect(httpClient.post).toHaveBeenCalledWith(
        '/transfers/trf-001/cancel',
        { reason: 'Đổi kế hoạch', expectedRowVersion: 1 },
        expect.objectContaining({
          headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }),
        })
      );
      expect(result.status).toBe('Cancelled');
    });

    it('returnToSource() sends reason and expectedRowVersion', async () => {
      vi.mocked(httpClient.post).mockResolvedValueOnce({
        data: { data: { ...baseResponse, status: 'Returned', note: 'Xe hỏng quay đầu' } },
      });

      const result = await transferService.returnToSource('trf-001', 'Xe hỏng quay đầu', 2);

      expect(httpClient.post).toHaveBeenCalledWith(
        '/transfers/trf-001/return',
        { reason: 'Xe hỏng quay đầu', expectedRowVersion: 2 },
        expect.objectContaining({
          headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }),
        })
      );
      expect(result.status).toBe('Returned');
    });
  });
});
