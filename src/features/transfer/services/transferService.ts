import { httpClient } from '../../../api/httpClient';
import type { BatchItem, ProductUnitOption, TransferItem, TransferOrder } from '../types';
import { formatDateTimeVN, isBatchExpired } from '../utils/transferDate';

type ApiEnvelope<T> = { data?: T; Data?: T };
type ApiPage<T> = {
  items?: T[];
  Items?: T[];
  totalCount?: number;
  TotalCount?: number;
  totalItems?: number;
  TotalItems?: number;
  totalPages?: number;
  TotalPages?: number;
};

export type ApiTransferLine = {
  id: string;
  sourceBranchStockId: string;
  destinationBranchStockId?: string | null;
  productId: string;
  productCode: string;
  productName: string;
  unit: string;
  batchCode: string;
  expiryDate?: string | null;
  sentQuantity: number;
  receivedQuantity: number;
  unitCost: number;
  lineAmount: number;
  note?: string | null;
};

export type ApiTransfer = {
  id: string;
  transferCode: string;
  fromBranchId: string;
  fromBranchName: string;
  toBranchId: string;
  toBranchName: string;
  status: string;
  hasDiscrepancy: boolean;
  rowVersion: number;
  createdBy?: string | null;
  createdByName: string;
  createdAt: string;
  dispatchedBy?: string | null;
  dispatchedByName?: string | null;
  dispatchedAt?: string | null;
  receivedBy?: string | null;
  receivedByName?: string | null;
  completedAt?: string | null;
  totalAmount: number;
  note?: string | null;
  items: ApiTransferLine[];
};

const unwrap = <T,>(response: ApiEnvelope<T>): T => (response?.data ?? response?.Data ?? response) as T;

const generateIdempotencyKey = (idempotencyKey?: string): string => {
  if (idempotencyKey?.trim()) return idempotencyKey.trim();
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
};

const idempotencyConfig = (idempotencyKey?: string) => ({
  headers: { 'Idempotency-Key': generateIdempotencyKey(idempotencyKey) },
});

/** Converts Vietnamese dd/MM/yyyy or ISO date text into UTC ISO string. */
export const toIsoDate = (value?: string): string | undefined => {
  if (!value || !value.trim()) return undefined;
  const trimmed = value.trim();
  const vietnameseDate = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (vietnameseDate) {
    const day = vietnameseDate[1].padStart(2, '0');
    const month = vietnameseDate[2].padStart(2, '0');
    const year = vietnameseDate[3];
    return `${year}-${month}-${day}T00:00:00Z`;
  }
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

/** Extracts a user-friendly Vietnamese message from API/network errors. */
export const getTransferErrorMessage = (error: unknown): string => {
  if (typeof error !== 'object' || error === null) {
    return error instanceof Error ? error.message : 'Không thể xử lý yêu cầu điều chuyển.';
  }

  const response = (error as { response?: { data?: unknown } }).response;
  const data = response?.data;
  if (typeof data === 'object' && data !== null) {
    const body = data as Record<string, unknown>;
    for (const key of ['message', 'Message', 'detail', 'Detail', 'title', 'Title']) {
      const message = body[key];
      if (typeof message === 'string' && message.trim()) return message;
    }

    const errors = body.errors ?? body.Errors;
    if (typeof errors === 'object' && errors !== null) {
      const firstError = Object.values(errors as Record<string, unknown>)
        .flatMap((value) => (Array.isArray(value) ? value : [value]))
        .find((value): value is string => typeof value === 'string' && Boolean(value.trim()));
      if (firstError) return firstError;
    }
  }

  return error instanceof Error ? error.message : 'Không thể xử lý yêu cầu điều chuyển.';
};

/** Maps backend TransferDto into frontend TransferOrder view model. */
export const mapTransfer = (dto: ApiTransfer): TransferOrder => ({
  id: dto.id,
  transferCode: dto.transferCode,
  fromBranchId: dto.fromBranchId,
  fromBranchName: dto.fromBranchName,
  toBranchId: dto.toBranchId,
  toBranchName: dto.toBranchName,
  createdBy: dto.createdByName || '',
  createdById: dto.createdBy ?? undefined,
  dispatchedById: dto.dispatchedBy ?? undefined,
  dispatchedByName: dto.dispatchedByName ?? undefined,
  receivedById: dto.receivedBy ?? undefined,
  receivedByName: dto.receivedByName ?? undefined,
  transferDate: formatDateTimeVN(dto.createdAt, dto.createdAt),
  createdAt: dto.createdAt,
  dispatchedAt: dto.dispatchedAt ?? undefined,
  completedAt: dto.completedAt ?? undefined,
  receiveDate: dto.status === 'Completed' && dto.completedAt
    ? formatDateTimeVN(dto.completedAt)
    : undefined,
  status: dto.status as TransferOrder['status'],
  hasDiscrepancy: Boolean(dto.hasDiscrepancy),
  rowVersion: dto.rowVersion ?? 1,
  totalAmount: dto.totalAmount ?? 0,
  note: dto.note ?? undefined,
  items: (dto.items ?? []).map((line): TransferItem => ({
    id: line.id,
    sourceBranchStockId: line.sourceBranchStockId,
    destinationBranchStockId: line.destinationBranchStockId ?? undefined,
    productId: line.productId,
    productCode: line.productCode,
    productName: line.productName,
    unitName: line.unit,
    onHandSender: 0,
    onHandReceiver: 0,
    sentQty: line.sentQuantity,
    receivedQty: line.receivedQuantity,
    unitPrice: line.unitCost,
    amount: line.lineAmount,
    batchNumber: line.batchCode,
    expiryDate: line.expiryDate ?? undefined,
    note: line.note ?? undefined,
  })),
});

export const transferService = {
  /** Loads active branches for sender/receiver dropdowns. */
  async branches() {
    const response = await httpClient.get<ApiEnvelope<ApiPage<{ id: string; branchCode?: string; code?: string; name: string; address?: string; phone?: string }>>>('/branches', {
      params: { pageIndex: 1, pageSize: 100, status: 'Active' },
    });
    const page = unwrap(response.data);
    const list = Array.isArray(page) ? page : (page?.items ?? page?.Items ?? []);
    return list.map((branch) => ({
      id: branch.id,
      code: branch.branchCode ?? branch.code ?? '',
      name: branch.name,
      address: branch.address,
      phone: branch.phone,
    }));
  },

  /** Loads all active products belonging to a source branch across pages (no silent 500-item truncation). */
  async products(branchId: string): Promise<TransferItem[]> {
    const pageSize = 500;
    const maxPages = 20;
    const allRaw: Array<Record<string, unknown>> = [];

    for (let pageIndex = 1; pageIndex <= maxPages; pageIndex += 1) {
      const response = await httpClient.get<ApiEnvelope<ApiPage<Record<string, unknown>>>>(`/branches/${branchId}/products`, {
        params: { PageIndex: pageIndex, PageSize: pageSize, Status: 'Active' },
      });
      const page = unwrap(response.data);
      const list = Array.isArray(page) ? page : (page?.items ?? page?.Items ?? []);
      allRaw.push(...list);

      if (Array.isArray(page) || list.length < pageSize) {
        break;
      }

      const totalCount = Number(page?.totalCount ?? page?.TotalCount ?? page?.totalItems ?? page?.TotalItems ?? 0);
      const totalPages = Number(page?.totalPages ?? page?.TotalPages ?? 0);
      if ((totalCount > 0 && allRaw.length >= totalCount) || (totalPages > 0 && pageIndex >= totalPages)) {
        break;
      }
    }

    const seenIds = new Set<string>();
    return allRaw
      .map((product) => {
        const id = String(product.productId ?? product.id ?? '');
        const stock = Number(product.currentStock ?? product.quantityOnHand ?? 0);
        const code = String(product.sku ?? product.productCode ?? product.code ?? '');
        const name = String(product.name ?? product.productName ?? '');
        const unit = String(product.stockUnit ?? product.baseUnit ?? product.unit ?? product.unitName ?? 'Cái');
        const price = Number(product.costPrice ?? product.averageCost ?? product.landedCostPerUnit ?? product.unitPrice ?? 0);
        const batches = Array.isArray(product.batches) ? (product.batches as Array<Record<string, unknown>>) : [];
        const rawUnitPrices = Array.isArray(product.unitPrices)
          ? (product.unitPrices as Array<Record<string, unknown>>)
          : Array.isArray(product.units)
            ? (product.units as Array<Record<string, unknown>>)
            : [];
        const unitsMap = new Map<string, ProductUnitOption>();
        unitsMap.set(unit.toLowerCase(), { unitName: unit, conversionRate: 1, isBaseUnit: true });
        for (const u of rawUnitPrices) {
          const uName = String(u.unitName ?? u.name ?? '').trim();
          const conv = Number(u.conversionRate ?? 1);
          if (!uName || !Number.isFinite(conv) || conv <= 0) continue;
          const isBase = Boolean(u.isBaseUnit) || uName.toLowerCase() === unit.toLowerCase();
          unitsMap.set(uName.toLowerCase(), {
            unitName: uName,
            conversionRate: isBase ? 1 : conv,
            isBaseUnit: isBase,
          });
        }
        const units = Array.from(unitsMap.values()).sort((a, b) => (a.isBaseUnit === b.isBaseUnit ? a.conversionRate - b.conversionRate : a.isBaseUnit ? -1 : 1));
        const sellRawByWeight = product.sellRawByWeight !== undefined ? Boolean(product.sellRawByWeight) : true;
        return {
          id,
          sourceBranchStockId: '',
          productId: id,
          productCode: code,
          productName: name,
          unitName: unit,
          baseUnitName: unit,
          conversionRate: 1,
          units,
          onHandSender: stock,
          onHandReceiver: 0,
          sentQty: 1,
          unitPrice: price,
          amount: price,
          hasBatchManagement: Boolean(product.hasBatches ?? (batches.length > 0)),
          sellRawByWeight,
          batches: batches.map((batch, index): BatchItem => {
            const expiryDate = String(batch.expiryDate ?? '');
            const branchStockId = String(batch.branchStockId ?? batch.id ?? '');
            return {
              id: branchStockId || `${id}-${index}`,
              branchStockId,
              productId: id,
              batchNumber: String(batch.batchCode ?? batch.batchNumber ?? ''),
              expiryDate,
              onHand: Number(batch.availableQuantity ?? batch.quantityOnHand ?? 0),
              sellRawByWeight,
              isExpired: isBatchExpired(expiryDate),
            };
          }),
        } satisfies TransferItem;
      })
      .filter((product) => {
        if (!product.productId || seenIds.has(product.productId)) return false;
        seenIds.add(product.productId);
        return true;
      });
  },

  /** Loads non-expired sellable BranchStocks at a source branch. */
  async batches(branchId: string): Promise<BatchItem[]> {
    const response = await httpClient.get<ApiEnvelope<Array<{ branchStockId: string; productId: string; batchCode?: string; expiryDate?: string; availableQuantity: number; sellRawByWeight?: boolean }>>>('/transfers/stock-batches', {
      params: { branchId },
    });
    const data = unwrap(response.data);
    const list = Array.isArray(data)
      ? data
      : (data as ApiPage<{ branchStockId: string; productId: string; batchCode?: string; expiryDate?: string; availableQuantity: number; sellRawByWeight?: boolean }>)?.items ??
        (data as ApiPage<{ branchStockId: string; productId: string; batchCode?: string; expiryDate?: string; availableQuantity: number; sellRawByWeight?: boolean }>)?.Items ??
        [];
    return list.map((batch, index): BatchItem => {
      const expiryDate = batch.expiryDate ?? '';
      return {
        id: batch.branchStockId || `${batch.productId}-${index}`,
        branchStockId: batch.branchStockId,
        productId: batch.productId,
        batchNumber: batch.batchCode ?? '',
        expiryDate,
        onHand: batch.availableQuantity,
        sellRawByWeight: batch.sellRawByWeight ?? true,
        isExpired: isBatchExpired(expiryDate),
      };
    });
  },

  /** Alias for batches(branchId). */
  async stockBatches(branchId: string) {
    return this.batches(branchId);
  },

  /** Queries paginated transfers with filters. */
  async list(params: Record<string, unknown> = {}) {
    const queryParams = { ...params };
    if (typeof queryParams.fromDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(queryParams.fromDate)) {
      queryParams.fromDate = `${queryParams.fromDate}T00:00:00`;
    }
    if (typeof queryParams.toDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(queryParams.toDate)) {
      queryParams.toDate = `${queryParams.toDate}T00:00:00`;
    }
    const response = await httpClient.get<ApiEnvelope<ApiPage<ApiTransfer>>>('/transfers', {
      params: queryParams,
    });
    const page = unwrap(response.data);
    const data = (page ?? {}) as ApiPage<ApiTransfer> & { totalItems?: number; TotalItems?: number; totalCount?: number; TotalCount?: number };
    const items = (data.items ?? data.Items ?? (Array.isArray(page) ? page : [])).map(mapTransfer);
    return {
      items,
      totalItems: data.totalItems ?? data.TotalItems ?? data.totalCount ?? data.TotalCount ?? items.length,
    };
  },

  /** Loads a single transfer by ID. */
  async get(id: string) {
    const response = await httpClient.get<ApiEnvelope<ApiTransfer>>(`/transfers/${id}`);
    return mapTransfer(unwrap(response.data));
  },

  /** Alias for get(id). */
  async getById(id: string) {
    return this.get(id);
  },

  /** Creates a Store-Owner transfer directly in Pending status. */
  async create(
    input: {
      fromBranchId: string;
      toBranchId: string;
      note?: string;
      items: TransferItem[];
    },
    idempotencyKey?: string
  ) {
    const response = await httpClient.post<ApiEnvelope<ApiTransfer>>(
      '/transfers',
      {
        fromBranchId: input.fromBranchId,
        toBranchId: input.toBranchId,
        note: input.note?.trim() || undefined,
        items: input.items.map((item) => ({
          sourceBranchStockId: item.sourceBranchStockId,
          quantity: item.sentQty,
          unit: item.unitName?.trim() || undefined,
          note: item.note?.trim() || undefined,
        })),
      },
      idempotencyConfig(idempotencyKey)
    );
    return mapTransfer(unwrap(response.data));
  },

  /** Dispatches a Pending transfer from the source branch. */
  async dispatch(id: string, expectedRowVersion?: number, idempotencyKey?: string) {
    const response = await httpClient.post<ApiEnvelope<ApiTransfer>>(
      `/transfers/${id}/dispatch`,
      expectedRowVersion ? { expectedRowVersion } : {},
      idempotencyConfig(idempotencyKey)
    );
    return mapTransfer(unwrap(response.data));
  },

  /** Confirms receipt at destination branch and records any discrepancy notes. */
  async receive(
    id: string,
    items: TransferItem[],
    note?: string,
    expectedRowVersion?: number,
    idempotencyKey?: string
  ) {
    const response = await httpClient.put<ApiEnvelope<ApiTransfer>>(
      `/transfers/${id}/receive`,
      {
        expectedRowVersion,
        note: note?.trim() || undefined,
        items: items.map((item) => ({
          detailId: item.id,
          receivedQuantity: item.receivedQty ?? item.sentQty,
          note: item.note?.trim() || ((item.receivedQty ?? item.sentQty) < item.sentQty ? note?.trim() : undefined),
        })),
      },
      idempotencyConfig(idempotencyKey)
    );
    return mapTransfer(unwrap(response.data));
  },

  /** Cancels a Pending transfer before dispatch. */
  async cancel(id: string, reason: string, expectedRowVersion?: number, idempotencyKey?: string) {
    const response = await httpClient.post<ApiEnvelope<ApiTransfer>>(
      `/transfers/${id}/cancel`,
      { reason, expectedRowVersion },
      idempotencyConfig(idempotencyKey)
    );
    return mapTransfer(unwrap(response.data));
  },

  /** Confirms an InTransit shipment returned to the source branch. */
  async returnToSource(id: string, reason: string, expectedRowVersion?: number, idempotencyKey?: string) {
    const response = await httpClient.post<ApiEnvelope<ApiTransfer>>(
      `/transfers/${id}/return`,
      { reason, expectedRowVersion },
      idempotencyConfig(idempotencyKey)
    );
    return mapTransfer(unwrap(response.data));
  },
};
