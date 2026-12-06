import { httpClient } from '../../../api/httpClient';
import type { ApiResponse } from '../../../api/types';

export type ReturnRefundMethod = 'CASH' | 'BANK_TRANSFER' | null;

export interface CreateGoodsReceiptReturnLinePayload {
  goodsReceiptDetailId: string;
  productId: string;
  unitId?: string | null;
  conversionRate: number;
  branchStockId?: string | null;
  batchCode?: string | null;
  expiryDate?: string | null;
  returnQty: number;
  unitPrice: number;
}

export interface CreateGoodsReceiptReturnRequest {
  goodsReceiptId: string;
  branchId: string;
  supplierId: string;
  returnDate: string;
  refundAmount: number;
  refundMethod: ReturnRefundMethod;
  note?: string | null;
  lines: CreateGoodsReceiptReturnLinePayload[];
}

export interface GoodsReceiptReturnDto {
  id: string;
  code: string;
  goodsReceiptId: string;
  totalReturnAmount: number;
  refundAmount: number;
  createdAt: string;
}

/**
 * API contract cho nghiệp vụ Trả hàng từ phiếu nhập (RTV).
 * Không giả lập thành công nếu Backend chưa triển khai endpoint.
 */
export const goodsReceiptReturnApi = {
  async createReturn(payload: CreateGoodsReceiptReturnRequest): Promise<GoodsReceiptReturnDto> {
    try {
      const res = await httpClient.post<ApiResponse<GoodsReceiptReturnDto>>(
        '/v1/goods-receipt-returns',
        payload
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
      throw new Error(
        err?.response?.data?.message ||
          err?.message ||
          'Không thể lập phiếu trả hàng nhập. Vui lòng thử lại.'
      );
    }
  },
};
