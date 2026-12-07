import { httpClient } from '../../../api/httpClient';
import type { ApiResponse, PagedResult } from '../../../api/types';

export type ReturnRefundMethod = 'CASH' | 'BANK_TRANSFER' | null;

export interface CreateGoodsReceiptReturnLinePayload {
  goodsReceiptDetailId?: string | null;
  productId: string;
  unitId?: string | null;
  unitName?: string | null;
  conversionRate: number;
  branchStockId?: string | null;
  batchCode?: string | null;
  expiryDate?: string | null;
  returnQty: number;
  returnUnitPrice: number;
}

export interface CreateGoodsReceiptReturnRequest {
  goodsReceiptId?: string | null;
  branchId: string;
  supplierId: string;
  returnDate: string;
  refundAmount: number;
  refundMethod: ReturnRefundMethod;
  cashbookAccountId?: string | null;
  note?: string | null;
  lines: CreateGoodsReceiptReturnLinePayload[];
}

export interface GoodsReceiptReturnLineDto {
  id: string;
  goodsReceiptDetailId?: string | null;
  productId: string;
  productCode: string;
  productName: string;
  unitId?: string | null;
  unitName: string;
  conversionRate: number;
  branchStockId?: string | null;
  batchCode?: string | null;
  expiryDate?: string | null;
  returnQty: number;
  baseQty: number;
  unitCost: number;
  returnUnitPrice: number;
  lineAmount: number;
  inventoryOutValue?: number;
  lossAmount?: number;
}

export interface GoodsReceiptReturnDto {
  id: string;
  code: string;
  goodsReceiptId?: string | null;
  goodsReceiptCode?: string;
  branchId?: string;
  branchName?: string;
  supplierId?: string;
  supplierCode?: string;
  supplierName?: string;
  status?: string;
  totalReturnAmount: number;
  totalInventoryOutValue?: number;
  totalLossAmount?: number;
  refundAmount: number;
  debtAdjustmentAmount?: number;
  refundMethod?: ReturnRefundMethod;
  note?: string | null;
  createdByName?: string | null;
  createdAt: string;
  lines?: GoodsReceiptReturnLineDto[];
}

export interface SupplierReturnableStockUnitOption {
  unitId?: string | null;
  unitName: string;
  conversionRate: number;
  isBaseUnit: boolean;
}

export interface SupplierReturnableStockDto {
  branchStockId: string;
  productId: string;
  productCode: string;
  productName: string;
  barcode?: string | null;
  baseUnit: string;
  hasBatches: boolean;
  sellRawByWeight: boolean;
  nearExpiryThresholdDays?: number | null;
  batchCode: string;
  expiryDate?: string | null;
  quantityOnHand: number;
  importedFromSupplierBaseQty: number;
  returnedToSupplierBaseQty: number;
  maxReturnableBaseQty: number;
  latestPurchaseUnitCost: number;
  costPrice: number;
  availableUnits?: SupplierReturnableStockUnitOption[];
}

export interface GoodsReceiptReturnQueryFilter {
  goodsReceiptId?: string;
  branchId?: string;
  supplierId?: string;
  keyword?: string;
  fromDate?: string;
  toDate?: string;
  pageIndex?: number;
  pageSize?: number;
}

const generateIdempotencyKey = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `grr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

/**
 * API contract cho nghiệp vụ Trả hàng từ phiếu nhập (RTV).
 */
export const goodsReceiptReturnApi = {
  async getReturns(
    filter: GoodsReceiptReturnQueryFilter = {}
  ): Promise<PagedResult<GoodsReceiptReturnDto>> {
    const res = await httpClient.get<ApiResponse<PagedResult<GoodsReceiptReturnDto>>>(
      '/v1/goods-receipt-returns',
      { params: filter }
    );
    if (!res.data?.success || !res.data.data) {
      throw new Error(res.data?.message || 'Không thể tải danh sách phiếu trả hàng nhập.');
    }
    return res.data.data;
  },

  async getReturnById(id: string): Promise<GoodsReceiptReturnDto | null> {
    try {
      const res = await httpClient.get<ApiResponse<GoodsReceiptReturnDto>>(
        `/v1/goods-receipt-returns/${id}`
      );
      return res.data?.success ? (res.data.data ?? null) : null;
    } catch (err: any) {
      if (err?.response?.status === 404) return null;
      throw err;
    }
  },

  async getReturnableStocks(
    branchId: string,
    supplierId: string
  ): Promise<SupplierReturnableStockDto[]> {
    const res = await httpClient.get<ApiResponse<SupplierReturnableStockDto[]>>(
      '/v1/goods-receipt-returns/returnable-stocks',
      { params: { branchId, supplierId } }
    );
    if (!res.data?.success) {
      throw new Error(
        res.data?.message || 'Không thể tải danh sách sản phẩm & lô đã nhập từ nhà cung cấp.'
      );
    }
    return res.data.data ?? [];
  },

  async createReturn(
    payload: CreateGoodsReceiptReturnRequest,
    idempotencyKey?: string
  ): Promise<GoodsReceiptReturnDto> {
    try {
      const res = await httpClient.post<ApiResponse<GoodsReceiptReturnDto>>(
        '/v1/goods-receipt-returns',
        payload,
        {
          headers: {
            'Idempotency-Key': idempotencyKey || generateIdempotencyKey(),
          },
        }
      );
      if (!res.data?.success || !res.data.data) {
        throw new Error(res.data?.message || 'Không thể lập phiếu trả hàng nhập.');
      }
      return res.data.data;
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 404 || status === 405 || status === 501) {
        throw new Error(
          'Chức năng lưu phiếu trả hàng nhập chưa được kích hoạt trên máy chủ (API /api/v1/goods-receipt-returns chưa triển khai). Dữ liệu phiếu nhập gốc không bị thay đổi.'
        );
      }
      const wrappedError = new Error(
        err?.response?.data?.message ||
          err?.message ||
          'Không thể lập phiếu trả hàng nhập. Vui lòng thử lại.'
      ) as Error & { errorCode?: string; status?: number };
      wrappedError.errorCode = err?.response?.data?.errorCode || err?.response?.data?.code;
      wrappedError.status = status;
      throw wrappedError;
    }
  },
};
