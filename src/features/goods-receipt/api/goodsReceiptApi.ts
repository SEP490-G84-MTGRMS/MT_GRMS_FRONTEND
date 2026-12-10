import { httpClient } from '../../../api/httpClient';
import type { ApiResponse, PagedResult } from '../../../api/types';
import type { GoodsReceiptListItem, GrnFilterState } from '../types/grn.types';

export interface BackendGoodsReceiptUnitOption {
  unitId?: string | null;
  unitName: string;
  conversionRate: number;
  isBaseUnit: boolean;
}

export interface BackendGoodsReceiptLineDto {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  baseUnit?: string;
  hasBatches?: boolean;
  sellRawByWeight?: boolean;
  unitId?: string;
  unitName: string;
  conversionRate: number;
  receivedQty: number;
  baseQty?: number;
  unitPrice: number;
  discountAmount: number;
  lineAmount: number;
  purchaseUnitCost: number;
  batchCode?: string;
  expiryDate?: string;
  branchStockId?: string;
  note?: string;
  returnedQty?: number;
  returnedBaseQty?: number;
  returnableQty?: number;
  returnableBaseQty?: number;
  availableStockBaseQty?: number | null;
  availableUnits?: BackendGoodsReceiptUnitOption[];
}

export interface BackendGoodsReceiptDto {
  id: string;
  code: string;
  branchId: string;
  branchName: string;
  supplierId?: string | null;
  supplierCode: string;
  supplierName: string;
  status: 'DRAFT' | 'COMPLETED' | 'CANCELLED';
  invoiceNo?: string;
  subTotal: number;
  discountAmount: number;
  grandTotal: number;
  paidAmount: number;
  debtAmount?: number;
  paymentMethod?: string | null;
  note?: string;
  rowVersion: number;
  createdBy?: string;
  createdByName?: string | null;
  createdAt: string;
  updatedAt?: string;
  cancelledByUserId?: string;
  cancelledAtUtc?: string;
  cancellationReason?: string;
  lines: BackendGoodsReceiptLineDto[];
}

const mapUiStatusToBackend = (status?: string): string | undefined => {
  if (!status || status === 'ALL') return undefined;
  if (status === 'CONFIRMED' || status === 'COMPLETED') return 'COMPLETED';
  if (status === 'DRAFT') return 'DRAFT';
  if (status === 'CANCELLED') return 'CANCELLED';
  return undefined;
};

const mapBackendStatusToUi = (
  status: BackendGoodsReceiptDto['status']
): GoodsReceiptListItem['status'] => {
  if (status === 'COMPLETED') return 'COMPLETED';
  if (status === 'CANCELLED') return 'CANCELLED';
  return 'DRAFT';
};

const mapDtoToListItem = (dto: BackendGoodsReceiptDto): GoodsReceiptListItem => {
  const lines = dto.lines ?? [];
  const createdIso = dto.createdAt || new Date().toISOString();
  return {
    id: dto.id,
    code: dto.code,
    type: 'FROM_PO',
    typeLabel: 'Nhập trực tiếp',
    receiveDate: new Date(createdIso).toLocaleString('vi-VN'),
    rawDate: createdIso.slice(0, 10),
    branchId: dto.branchId,
    branchName: dto.branchName || '',
    supplierId: dto.supplierId || '',
    supplierName: dto.supplierName || '',
    supplierCode: dto.supplierCode || '',
    poReference: '-',
    lineCount: lines.length,
    totalAmount: dto.grandTotal,
    status: mapBackendStatusToUi(dto.status),
    receiverName: dto.createdByName?.trim() || '—',
    notes: dto.note,
    items: lines.map((l) => ({
      id: l.id,
      productId: l.productId,
      unitId: l.unitId,
      conversionRate: l.conversionRate ?? 1,
      productCode: l.productCode,
      productName: l.productName,
      unit: l.unitName,
      orderedQty: l.receivedQty,
      receivedQty: l.receivedQty,
      acceptedQty: l.receivedQty,
      differenceQty: 0,
      hasBatches: Boolean(l.hasBatches),
      unitPrice: l.unitPrice,
      discountAmount: l.discountAmount ?? 0,
      lineTotal: l.lineAmount,
      batchCode: l.batchCode,
      expiryDate: l.expiryDate,
      note: l.note,
    })),
  };
};

export const goodsReceiptApi = {
  async getGoodsReceipts(
    filter: Partial<GrnFilterState>
  ): Promise<{ items: GoodsReceiptListItem[]; totalCount: number }> {
    const params = new URLSearchParams();
    if (filter.branchId && filter.branchId !== 'ALL') params.append('branchId', filter.branchId);
    if (filter.supplierId && filter.supplierId !== 'ALL') params.append('supplierId', filter.supplierId);

    const tab = filter.tab || 'ALL';
    if (tab === 'DRAFT') {
      params.append('status', 'DRAFT');
    } else if (tab === 'COMPLETED') {
      params.append('status', 'COMPLETED');
    } else {
      const backendStatus = mapUiStatusToBackend(filter.status);
      if (backendStatus) params.append('status', backendStatus);
    }

    if (filter.keyword?.trim()) params.append('keyword', filter.keyword.trim());
    if (filter.dateFrom) params.append('fromDate', filter.dateFrom);
    if (filter.dateTo) params.append('toDate', filter.dateTo);
    params.append('pageIndex', String(filter.pageIndex || 1));
    params.append('pageSize', String(filter.pageSize || 20));

    try {
      const res = await httpClient.get<ApiResponse<PagedResult<BackendGoodsReceiptDto>>>(
        `/v1/goods-receipts?${params.toString()}`
      );

      if (res.data?.success && res.data.data) {
        const paged = res.data.data;
        return {
          items: (paged.items ?? []).map(mapDtoToListItem),
          totalCount: paged.totalItems ?? 0,
        };
      }

      return { items: [], totalCount: 0 };
    } catch (err: any) {
      throw new Error(
        err.response?.data?.message || err.message || 'Không thể tải danh sách phiếu nhập kho.'
      );
    }
  },

  async getGoodsReceiptById(id: string): Promise<BackendGoodsReceiptDto | null> {
    const res = await httpClient.get<ApiResponse<BackendGoodsReceiptDto>>(`/v1/goods-receipts/${id}`);
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    return null;
  },

  async createGoodsReceipt(command: Record<string, unknown>): Promise<BackendGoodsReceiptDto> {
    const res = await httpClient.post<ApiResponse<BackendGoodsReceiptDto>>('/v1/goods-receipts', command);
    if (!res.data?.success || !res.data.data) {
      throw new Error(res.data?.message || 'Không thể tạo phiếu nhập kho.');
    }
    return res.data.data;
  },

  async updateDraftGoodsReceipt(
    id: string,
    command: Record<string, unknown>
  ): Promise<BackendGoodsReceiptDto> {
    const res = await httpClient.put<ApiResponse<BackendGoodsReceiptDto>>(
      `/v1/goods-receipts/${id}`,
      command
    );
    if (!res.data?.success || !res.data.data) {
      throw new Error(res.data?.message || 'Không thể cập nhật phiếu nhập kho nháp.');
    }
    return res.data.data;
  },

  async completeGoodsReceipt(
    id: string,
    payload?:
      | {
          rowVersion?: number;
          paidAmount?: number;
          paymentMethod?: string | null;
          cashbookAccountId?: string | null;
          note?: string;
        }
      | string
  ): Promise<BackendGoodsReceiptDto> {
    const body = typeof payload === 'string' ? { note: payload } : (payload ?? {});
    const res = await httpClient.post<ApiResponse<BackendGoodsReceiptDto>>(
      `/v1/goods-receipts/${id}/complete`,
      body
    );
    if (!res.data?.success || !res.data.data) {
      throw new Error(res.data?.message || 'Không thể hoàn tất phiếu nhập kho.');
    }
    return res.data.data;
  },

  async cancelGoodsReceipt(
    id: string,
    reason: string,
    rowVersion?: number,
    refundToCashbook?: boolean
  ): Promise<BackendGoodsReceiptDto> {
    try {
      const res = await httpClient.post<ApiResponse<BackendGoodsReceiptDto>>(
        `/v1/goods-receipts/${id}/cancel`,
        { reason, rowVersion, refundToCashbook }
      );
      if (!res.data?.success || !res.data.data) {
        throw new Error(res.data?.message || 'Không thể hủy phiếu nhập kho.');
      }
      return res.data.data;
    } catch (err: any) {
      throw new Error(
        err?.response?.data?.message || err?.message || 'Không thể hủy phiếu nhập kho.'
      );
    }
  },
};
