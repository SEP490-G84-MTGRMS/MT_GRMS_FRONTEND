export type StocktakeStatus = 'DRAFT' | 'COMPLETED';

export type StocktakeScopeType =
  | 'ALL'
  | 'CATEGORY'
  | 'PRODUCT'
  | 'LOT'
  | 'FULL_BRANCH'
  | 'BY_CATEGORY'
  | 'SELECTED_ITEMS';

export interface StocktakeCountUnitOption {
  name: string;
  /** 1 đơn vị này = bao nhiêu đơn vị tồn (base). */
  toStockRate: number;
}

export interface StocktakeLine {
  id: string;
  branchStockId?: string | null;
  productId: string;
  sku: string;
  productName: string;
  categoryName?: string;
  unit: string;
  hasBatches?: boolean;
  batchCode?: string | null;
  expiryDate?: string | null;
  unitCost: number;
  systemQty: number;
  currentOnHandQty?: number;
  actualQty: number;
  varianceQty: number;
  note?: string | null;
}

export interface StocktakeListItem {
  id: string;
  code: string;
  branchId: string;
  branchCode: string;
  branchName: string;
  scopeType: StocktakeScopeType | string;
  reasonType?: string;
  status: StocktakeStatus;
  createdByName: string;
  createdAt: string;
  completedAt?: string | null;
  lineCount: number;
  discrepancyLines: number;
  totalSystemQty: number;
  totalActualQty: number;
  totalVarianceQty: number;
  totalVarianceValue: number;
  note?: string | null;
}

export interface StocktakeDetail extends StocktakeListItem {
  lines: StocktakeLine[];
}

export interface StocktakeFilterState {
  keyword: string;
  branchId: string;
  status: '' | StocktakeStatus;
  pageIndex: number;
  pageSize: number;
}

export interface UpsertStocktakeLineInput {
  id?: string | null;
  branchStockId?: string | null;
  productId: string;
  sku: string;
  productName: string;
  /** Nhãn ĐVT đang chọn để nhập (có thể là thùng / chai…). */
  unit: string;
  /** ĐVT tồn kho (base) — luôn lưu số liệu theo đơn vị này khi gửi BE. */
  stockUnit?: string;
  purchaseUnit?: string;
  purchaseToStockRate?: number;
  /** ĐVT đang dùng để nhập số trên form. */
  countUnit?: string;
  countToStockRate?: number;
  countUnitOptions?: StocktakeCountUnitOption[];
  batchCode?: string | null;
  expiryDate?: string | null;
  unitCost: number;
  systemQty: number;
  actualQty: number;
  note?: string | null;
}

export interface CreateStocktakePayload {
  branchId: string;
  scopeType: string;
  reasonType?: string;
  note?: string | null;
  completeImmediately: boolean;
  createdByName?: string | null;
  lines: UpsertStocktakeLineInput[];
}

export const SCOPE_TYPE_LABELS: Record<string, string> = {
  FULL_BRANCH: 'Toàn bộ chi nhánh',
  ALL: 'Toàn bộ chi nhánh',
  BY_CATEGORY: 'Theo ngành hàng',
  CATEGORY: 'Theo ngành hàng',
  SELECTED_ITEMS: 'Theo lô / sản phẩm chọn',
  LOT: 'Theo lô / sản phẩm chọn',
  PRODUCT: 'Theo sản phẩm',
};
