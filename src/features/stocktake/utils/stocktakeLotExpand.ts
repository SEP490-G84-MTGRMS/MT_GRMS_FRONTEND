import { httpClient } from '../../../api/httpClient';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import type { BatchItem, BatchStatus } from '../../batch/types/batch.types';

export interface StocktakeCatalogProduct {
  productId: string;
  sku: string;
  barcode: string;
  productName: string;
  categoryName: string;
  branchId: string;
  branchName: string;
  stockUnit: string;
  avgCost: number;
  totalStockQty: number;
  lotCount: number;
  lots: BatchItem[];
}

const mapBatchStatus = (raw?: string | null): BatchStatus => {
  if (raw === 'Expired') return 'Expired';
  if (raw === 'Critical') return 'Critical';
  if (raw === 'Warning') return 'Warning';
  return 'Normal';
};

const formatViDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
};

/* eslint-disable @typescript-eslint/no-explicit-any */
const mapInventoryBatchToBatchItem = (
  item: any,
  batch: any,
  fallbackBranchId: string
): BatchItem => {
  const qty = Number(batch.quantityOnHand ?? batch.availableQty ?? 0);
  const avail = Number(batch.availableQty ?? qty);
  const cost = Number(item.avgCost ?? 0);
  const unit = (item.unit || 'Cái').trim() || 'Cái';
  const rawExpiry =
    typeof batch.expiryDate === 'string' && batch.expiryDate
      ? batch.expiryDate.slice(0, 10)
      : '';

  return {
    id: String(batch.batchId ?? batch.id ?? ''),
    batchCode: batch.batchCode && batch.batchCode !== '—' ? String(batch.batchCode) : '—',
    productId: String(item.productId ?? ''),
    sku: String(item.sku ?? ''),
    productName: String(item.productName ?? 'Sản phẩm'),
    categoryName: String(item.categoryName ?? 'Chung'),
    branchId: String(item.branchId ?? fallbackBranchId),
    branchName: String(item.branchName ?? ''),
    supplierId: '',
    supplierName: '',
    mfgDate: formatViDate(batch.mfgDate),
    expiryDate: formatViDate(batch.expiryDate),
    rawExpiryDate: rawExpiry,
    daysLeft:
      batch.daysLeft === null || batch.daysLeft === undefined ? 9999 : Number(batch.daysLeft),
    qtyInitial: qty,
    qtyCurrent: qty,
    qtyAvailable: avail,
    unit,
    stockUnit: unit,
    purchaseToStockRate: 1,
    costPrice: cost,
    totalValuation: qty * cost,
    status: mapBatchStatus(batch.status),
    zoneArea: '',
    shelfLocation: String(item.locationShelf ?? ''),
    originalGrnNo: '',
    movements: [],
  };
};
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * Lấy danh sách sản phẩm đang có tồn kho (> 0) kèm các lô (BranchStocks) tại chi nhánh
 * thông qua API live `GET /api/inventory`.
 */
export async function fetchBranchInventoryProducts(
  branchId: string,
  keyword = '',
  pageSize = 200
): Promise<StocktakeCatalogProduct[]> {
  if (!branchId) return [];

  const params: Record<string, string | number> = {
    branchId,
    pageIndex: 1,
    pageSize,
  };
  const kw = keyword.trim();
  if (kw) {
    params.keyword = kw;
  }

  const res = await httpClient.get('/inventory', { params });
  const rawItems = res.data?.data?.items;
  if (!Array.isArray(rawItems)) return [];

  const products: StocktakeCatalogProduct[] = [];
  for (const item of rawItems) {
    const rawBatches = Array.isArray(item.batches) ? item.batches : [];
    const lots = rawBatches
      .map((b: unknown) => mapInventoryBatchToBatchItem(item, b, branchId))
      .filter((l: BatchItem) => l.id && l.qtyCurrent > 0);

    if (lots.length === 0) continue;

    const totalStockQty = lots.reduce((sum: number, l: BatchItem) => sum + l.qtyCurrent, 0);
    const stockUnit = (item.unit || 'Cái').trim() || 'Cái';

    products.push({
      productId: String(item.productId ?? ''),
      sku: String(item.sku ?? ''),
      barcode: String(item.barcode ?? ''),
      productName: String(item.productName ?? 'Sản phẩm'),
      categoryName: String(item.categoryName ?? 'Chung'),
      branchId: String(item.branchId ?? branchId),
      branchName: String(item.branchName ?? ''),
      stockUnit,
      avgCost: Number(item.avgCost ?? 0),
      totalStockQty,
      lotCount: lots.length,
      lots,
    });
  }

  products.sort((a, b) => a.sku.localeCompare(b.sku));
  return products;
}

/** Lấy toàn bộ lô đang có tồn (QOH > 0) của 1 sản phẩm tại chi nhánh. */
export async function fetchLotsForProduct(
  branchId: string,
  productId: string,
  skuOrNameHint?: string
): Promise<BatchItem[]> {
  const products = await fetchBranchInventoryProducts(branchId, skuOrNameHint || '', 200);
  const found = products.find((p) => p.productId === productId);
  if (found && found.lots.length > 0) {
    return found.lots;
  }

  // Fallback nếu hint quá hẹp: tải danh sách chi nhánh không keyword
  if (skuOrNameHint) {
    const broad = await fetchBranchInventoryProducts(branchId, '', 500);
    const broadFound = broad.find((p) => p.productId === productId);
    if (broadFound && broadFound.lots.length > 0) {
      return broadFound.lots;
    }
  }

  return [];
}

/**
 * Lấy tồn kho hiện tại (QuantityOnHand theo ĐVT gốc) cho các dòng đang có trên phiếu kiểm kê.
 * Gọi theo từng productId để không bị giới hạn phân trang; lô đã bán hết sẽ trả về 0.
 */
export async function fetchLatestOnHandForLines(
  branchId: string,
  lines: Array<{ productId: string; branchStockId?: string | null }>
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (!branchId || lines.length === 0) return result;

  const productIds = [...new Set(lines.map((l) => l.productId).filter(Boolean))];
  const batchesByProduct = await Promise.all(
    productIds.map(async (productId) => {
      const rows = await inventoryApi.getProductBatches(productId, branchId);
      return rows;
    })
  );

  const liveQtyByStockId = new Map<string, number>();
  for (const rows of batchesByProduct) {
    for (const row of rows) {
      if (row.id) {
        liveQtyByStockId.set(row.id, Number(row.quantityOnHand ?? 0));
      }
    }
  }

  for (const line of lines) {
    if (!line.branchStockId) continue;
    result.set(line.branchStockId, liveQtyByStockId.get(line.branchStockId) ?? 0);
  }

  return result;
}

const INTERNAL_UID_HEX_REGEX = /^[0-9a-f]{32}$/i;

/**
 * Hiển thị mã lô thân thiện:
 * - Sản phẩm không theo lô (HasBatches = false / ExpiryDate = null và BatchCode là chuỗi UID 32 ký tự hex) → hiển thị "—".
 */
export function formatStocktakeBatchCode(
  batchCode?: string | null,
  expiryDate?: string | null,
  hasBatches?: boolean
): string {
  if (hasBatches === false) return '—';
  const trimmed = (batchCode || '').trim();
  if (!trimmed || trimmed === '—') return '—';
  if (!expiryDate && INTERNAL_UID_HEX_REGEX.test(trimmed)) return '—';
  return trimmed;
}

/** Gom batch list theo productId (giữ thứ tự xuất hiện). */
export function groupBatchesByProduct(items: BatchItem[]): Map<string, BatchItem[]> {
  const map = new Map<string, BatchItem[]>();
  for (const b of items) {
    const list = map.get(b.productId) || [];
    list.push(b);
    map.set(b.productId, list);
  }
  return map;
}
