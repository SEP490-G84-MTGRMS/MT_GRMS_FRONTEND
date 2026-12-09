import { httpClient } from '../../../api/httpClient';
import type {
  StocktakeListItem,
  StocktakeDetail,
  StocktakeLine,
  StocktakeFilterState,
  CreateStocktakePayload,
} from '../types/stocktake.types';

const toApiDateOnly = (isoOrDate?: string | null): string | null => {
  if (!isoOrDate) return null;
  const trimmed = isoOrDate.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
const mapLineDto = (dto: any): StocktakeLine => {
  const systemQty = Number(dto.systemQty ?? 0);
  const actualQty = Number(dto.actualQty ?? 0);
  const varianceQty =
    dto.varianceQty !== undefined && dto.varianceQty !== null
      ? Number(dto.varianceQty)
      : actualQty - systemQty;

  return {
    id: dto.id,
    branchStockId: dto.branchStockId || null,
    productId: dto.productId,
    sku: dto.sku || '',
    productName: dto.productName || 'Sản phẩm',
    categoryName: dto.categoryName || 'Chung',
    unit: dto.unit || 'Cái',
    hasBatches: Boolean(dto.hasBatches),
    batchCode: dto.batchCode || null,
    expiryDate: dto.expiryDate || null,
    unitCost: Number(dto.unitCost ?? 0),
    systemQty,
    currentOnHandQty:
      dto.currentOnHandQty !== undefined && dto.currentOnHandQty !== null
        ? Number(dto.currentOnHandQty)
        : systemQty,
    actualQty,
    varianceQty,
    note: dto.note || null,
  };
};

const mapListItemDto = (dto: any): StocktakeListItem => ({
  id: dto.id,
  code: dto.code,
  branchId: dto.branchId,
  branchCode: dto.branchCode || '',
  branchName: dto.branchName || '',
  reasonType: dto.reasonType || 'PERIODIC',
  status: dto.status === 'COMPLETED' ? 'COMPLETED' : 'DRAFT',
  createdByName: dto.createdByName || 'Nhân viên',
  createdAt: dto.startedAt || dto.createdAt || new Date().toISOString(),
  completedAt: dto.completedAt || null,
  lineCount: Number(dto.totalLines ?? dto.lineCount ?? 0),
  discrepancyLines: Number(dto.discrepancyLines ?? 0),
  totalSystemQty: Number(dto.totalSystemQty ?? 0),
  totalActualQty: Number(dto.totalActualQty ?? 0),
  totalVarianceQty: Number(dto.totalVarianceQty ?? 0),
  totalVarianceValue: Number(dto.totalVarianceValue ?? 0),
  note: dto.note || null,
});
/* eslint-enable @typescript-eslint/no-explicit-any */

export const stocktakeApi = {
  async getList(filters: StocktakeFilterState): Promise<{
    items: StocktakeListItem[];
    totalCount: number;
    pageIndex: number;
    pageSize: number;
  }> {
    const params = new URLSearchParams();
    if (filters.keyword) params.append('keyword', filters.keyword);
    if (filters.branchId && filters.branchId !== 'ALL') params.append('branchId', filters.branchId);
    if (filters.status) params.append('status', filters.status);
    if (filters.reasonType) params.append('reasonType', filters.reasonType);
    params.append('pageIndex', String(filters.pageIndex));
    params.append('pageSize', String(filters.pageSize));

    const res = await httpClient.get(`/stocktakes?${params.toString()}`);
    const paged = res.data?.data;
    const rawItems = paged?.items || [];
    return {
      items: rawItems.map(mapListItemDto),
      totalCount: paged?.totalItems ?? paged?.totalCount ?? rawItems.length,
      pageIndex: paged?.page ?? paged?.pageIndex ?? filters.pageIndex,
      pageSize: paged?.pageSize || filters.pageSize,
    };
  },

  async getById(id: string): Promise<StocktakeDetail> {
    const res = await httpClient.get(`/stocktakes/${id}`);
    const dto = res.data?.data;
    if (!dto) {
      throw new Error(res.data?.message || 'Không tìm thấy phiếu kiểm kê.');
    }

    const lines: StocktakeLine[] = (dto.lines || []).map(mapLineDto);
    const discrepancyLines = lines.filter((l) => l.varianceQty !== 0).length;
    const totalSystemQty = lines.reduce((s, l) => s + l.systemQty, 0);
    const totalActualQty = lines.reduce((s, l) => s + l.actualQty, 0);
    const totalVarianceQty = lines.reduce((s, l) => s + l.varianceQty, 0);
    const totalVarianceValue = lines.reduce((s, l) => s + l.varianceQty * l.unitCost, 0);

    return {
      ...mapListItemDto(dto),
      lineCount: lines.length,
      discrepancyLines,
      totalSystemQty,
      totalActualQty,
      totalVarianceQty,
      totalVarianceValue,
      note: dto.note || null,
      lines,
    };
  },

  async create(payload: CreateStocktakePayload): Promise<StocktakeDetail> {
    const branchStockIds = payload.lines
      .map((l) => l.branchStockId)
      .filter((id): id is string => Boolean(id));

    const command = {
      branchId: payload.branchId,
      reasonType: payload.reasonType || 'PERIODIC',
      note: payload.note || null,
      branchStockIds: branchStockIds.length > 0 ? branchStockIds : null,
      categoryId: null,
      lines: payload.lines.map((l) => ({
        id: l.id || null,
        productId: l.productId,
        branchStockId: l.branchStockId || null,
        actualQty: l.actualQty,
        note: l.note || null,
        expectedSystemQty: l.systemQty,
        batchCode: l.batchCode || null,
        expiryDate: toApiDateOnly(l.expiryDate),
      })),
      completeImmediately: payload.completeImmediately,
      createdByName: payload.createdByName || null,
    };

    const res = await httpClient.post('/stocktakes', command);
    if (!res.data?.data) {
      throw new Error(res.data?.message || 'Không thể tạo phiếu kiểm kê.');
    }
    return this.getById(res.data.data.id);
  },

  async update(id: string, payload: CreateStocktakePayload): Promise<StocktakeDetail> {
    const command = {
      reasonType: payload.reasonType || null,
      note: payload.note || null,
      lines: payload.lines.map((l) => ({
        id: l.id || null,
        productId: l.productId,
        branchStockId: l.branchStockId || null,
        actualQty: l.actualQty,
        note: l.note || null,
        expectedSystemQty: l.systemQty,
        batchCode: l.batchCode || null,
        expiryDate: toApiDateOnly(l.expiryDate),
      })),
      completeImmediately: payload.completeImmediately,
    };

    const res = await httpClient.put(`/stocktakes/${id}`, command);
    if (!res.data?.data) {
      throw new Error(res.data?.message || 'Không thể cập nhật phiếu kiểm kê.');
    }
    return this.getById(id);
  },

  async complete(id: string): Promise<StocktakeDetail> {
    const res = await httpClient.post(`/stocktakes/${id}/complete`);
    if (!res.data?.data) {
      throw new Error(res.data?.message || 'Không thể hoàn thành phiếu kiểm kê.');
    }
    return this.getById(id);
  },
};
