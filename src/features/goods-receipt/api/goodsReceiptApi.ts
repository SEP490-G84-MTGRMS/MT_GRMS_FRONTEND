import { httpClient } from '../../../api/httpClient';
import type { ApiResponse, PagedResult } from '../../../api/types';
import type { GoodsReceiptListItem, GrnFilterState } from '../types/grn.types';

export interface BackendGoodsReceiptDto {
  id: string;
  code: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  branchId: string;
  branchCode: string;
  branchName: string;
  status: 'DRAFT' | 'COMPLETED' | 'CANCELLED';
  receivedAtUtc: string;
  invoiceNo?: string;
  receiverUserId: string;
  receiverName?: string;
  confirmedByUserId?: string;
  confirmedByName?: string;
  confirmedAtUtc?: string;
  cancelledByUserId?: string;
  cancelledByName?: string;
  cancelledAtUtc?: string;
  cancellationReason?: string;
  subTotal: number;
  discountAmount: number;
  vatPercent: number;
  vatAmount: number;
  grandTotal: number;
  paymentMethod: string;
  paymentDueDate?: string;
  totalItems: number;
  totalReceivedQty: number;
  totalAcceptedQty: number;
  note?: string;
  lines: Array<{
    id: string;
    productId: string;
    productCode: string;
    productName: string;
    unitId?: string;
    unit: string;
    unitName?: string;
    conversionRate?: number;
    hasBatches: boolean;
    deliveredQty: number;
    acceptedQty: number;
    unitPrice: number;
    lineAmount: number;
    batchCode?: string;
    manufactureDate?: string;
    expiryDate?: string;
    isNearExpiry: boolean;
    discountAllocated: number;
    vatAllocated: number;
    purchaseUnitCost: number;
    qualityStatus: string;
    note?: string;
  }>;
}

const mapUiStatusToBackend = (status?: string): string | undefined => {
  if (!status || status === 'ALL') return undefined;
  if (status === 'CONFIRMED') return 'COMPLETED';
  if (status === 'CANCELED' || status === 'CANCELLED') return 'CANCELLED';
  if (status === 'DRAFT') return 'DRAFT';
  if (status === 'COMPLETED') return 'COMPLETED';
  return undefined;
};

const mapBackendStatusToUi = (
  status: BackendGoodsReceiptDto['status']
): GoodsReceiptListItem['status'] => {
  if (status === 'CANCELLED') return 'CANCELED';
  if (status === 'COMPLETED') return 'CONFIRMED';
  return status;
};

const mapDtoToListItem = (dto: BackendGoodsReceiptDto): GoodsReceiptListItem => {
  const lines = dto.lines ?? [];
  return {
    id: dto.id,
    code: dto.code,
    type: 'FROM_PO',
    typeLabel: 'Nhập trực tiếp',
    receiveDate: new Date(dto.receivedAtUtc).toLocaleString('vi-VN'),
    rawDate: dto.receivedAtUtc.slice(0, 10),
    branchId: dto.branchId,
    branchName: dto.branchName || dto.branchCode,
    supplierId: dto.supplierId,
    supplierName: dto.supplierName,
    supplierCode: dto.supplierCode,
    poReference: '-',
    lineCount: dto.totalItems ?? lines.length,
    totalAmount: dto.grandTotal,
    status: mapBackendStatusToUi(dto.status),
    receiverName: dto.receiverName?.trim() || '—',
    confirmedByName: dto.confirmedByName?.trim() || undefined,
    cancelledByName: dto.cancelledByName?.trim() || undefined,
    hasMismatch: false,
    notes: dto.note,
    cancelledReason: dto.cancellationReason,
    items: lines.map((l) => ({
      id: l.id,
      productId: l.productId,
      unitId: l.unitId,
      conversionRate: l.conversionRate ?? 1,
      productCode: l.productCode,
      productName: l.productName,
      unit: l.unitName || l.unit,
      orderedQty: l.acceptedQty ?? l.deliveredQty,
      receivedQty: l.deliveredQty,
      acceptedQty: l.acceptedQty,
      rejectedQty: 0,
      shortageQty: 0,
      differenceQty: 0,
      unitPrice: l.unitPrice,
      lineTotal: l.lineAmount,
      batchCode: l.batchCode,
      manufactureDate: l.manufactureDate,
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
    if (tab === 'TODAY') {
      params.append('isTodayDelivery', 'true');
    } else if (tab === 'DRAFT') {
      params.append('status', 'DRAFT');
    } else if (tab === 'COMPLETED') {
      params.append('status', 'COMPLETED');
    } else if (tab === 'CANCELLED') {
      params.append('status', 'CANCELLED');
    } else {
      const backendStatus = mapUiStatusToBackend(filter.status);
      if (backendStatus) params.append('status', backendStatus);
      if (filter.status === 'TODAY') params.append('isTodayDelivery', 'true');
    }

    if (filter.keyword?.trim()) params.append('keyword', filter.keyword.trim());
    if (filter.dateFrom) params.append('fromDate', filter.dateFrom);
    if (filter.dateTo) params.append('toDate', filter.dateTo);
    params.append('pageIndex', String(filter.pageIndex || 1));
    params.append('pageSize', String(filter.pageSize || 20));

    try {
      const res = await httpClient.get<ApiResponse<PagedResult<BackendGoodsReceiptDto>>>(
        `/goods-receipts?${params.toString()}`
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
    const res = await httpClient.get<ApiResponse<BackendGoodsReceiptDto>>(`/goods-receipts/${id}`);
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    return null;
  },

  async createGoodsReceipt(command: Record<string, unknown>): Promise<BackendGoodsReceiptDto> {
    const res = await httpClient.post<ApiResponse<BackendGoodsReceiptDto>>('/goods-receipts', command);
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
      `/goods-receipts/${id}`,
      command
    );
    if (!res.data?.success || !res.data.data) {
      throw new Error(res.data?.message || 'Không thể cập nhật phiếu nhập kho nháp.');
    }
    return res.data.data;
  },

  async completeGoodsReceipt(id: string, note?: string): Promise<BackendGoodsReceiptDto> {
    const res = await httpClient.post<ApiResponse<BackendGoodsReceiptDto>>(
      `/goods-receipts/${id}/complete`,
      { note }
    );
    if (!res.data?.success || !res.data.data) {
      throw new Error(res.data?.message || 'Không thể hoàn tất phiếu nhập kho.');
    }
    return res.data.data;
  },

  async cancelGoodsReceipt(id: string, reason: string): Promise<BackendGoodsReceiptDto> {
    const res = await httpClient.post<ApiResponse<BackendGoodsReceiptDto>>(
      `/goods-receipts/${id}/cancel`,
      { reason }
    );
    if (!res.data?.success || !res.data.data) {
      throw new Error(res.data?.message || 'Không thể hủy phiếu nhập kho.');
    }
    return res.data.data;
  },
};
