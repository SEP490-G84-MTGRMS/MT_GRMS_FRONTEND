import type { BackendGoodsReceiptLineDto } from '../api/goodsReceiptApi';

export type CanonicalGrnStatus = 'DRAFT' | 'COMPLETED' | 'CANCELLED';

export interface GrnStatusBadgeMeta {
  label: string;
  bg: string;
  color: string;
  border: string;
}

export interface GroupedDetailBatchRow {
  lineId: string;
  branchStockId?: string;
  batchCode: string;
  expiryDate?: string;
  receivedQty: number;
}

export interface GroupedDetailItemRow {
  key: string;
  productId: string;
  productCode: string;
  productName: string;
  unitId?: string;
  unitName: string;
  conversionRate: number;
  receivedQty: number;
  unitPrice: number;
  discountAmount: number;
  lineAmount: number;
  hasBatches: boolean;
  batches: GroupedDetailBatchRow[];
  note?: string;
}

export const formatVnd = (val: number | null | undefined): string =>
  new Intl.NumberFormat('vi-VN').format(Math.round(Number(val) || 0));

export const formatQuantity = (val: number | null | undefined): string =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(Number(val) || 0);

export const formatDateTimeVi = (iso?: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const formatDateVi = (iso?: string | null): string => {
  if (!iso) return '—';
  const raw = String(iso).slice(0, 10);
  const parts = raw.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export const normalizeGrnStatus = (status?: string | null): CanonicalGrnStatus => {
  const s = (status || '').trim().toUpperCase();
  if (s === 'CANCELLED') return 'CANCELLED';
  if (s === 'COMPLETED' || s === 'CONFIRMED') return 'COMPLETED';
  return 'DRAFT';
};

export const getGrnStatusBadgeMeta = (status?: string | null): GrnStatusBadgeMeta => {
  const s = (status || '').trim().toUpperCase();
  if (s === 'TODAY') {
    return { label: 'Lịch nhận hôm nay', bg: '#f0f9ff', color: '#0369a1', border: '#bae6fd' };
  }
  if (s === 'DRAFT') {
    return { label: 'Bản nháp', bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
  }
  if (s === 'CANCELLED') {
    return { label: 'Đã hủy', bg: '#fef2f2', color: '#dc2626', border: '#fecaca' };
  }
  return { label: 'Đã nhập kho', bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' };
};

export const formatPaymentMethodLabel = (
  paymentMethod?: string | null,
  paidAmount = 0
): string => {
  if (!paidAmount || paidAmount <= 0 || !paymentMethod) {
    return 'Chưa thanh toán (Ghi công nợ)';
  }
  const normalized = paymentMethod.trim().toUpperCase();
  if (normalized === 'CASH') return 'Tiền mặt';
  if (normalized === 'BANK_TRANSFER' || normalized === 'BANK') return 'Chuyển khoản';
  return paymentMethod;
};

/**
 * Giá nhập thực tế sau giảm giá trên 1 đơn vị nhập (đã trừ giảm giá dòng & giảm giá toàn phiếu phân bổ).
 * Giữ nguyên độ chính xác thập phân (không làm tròn trước khi nhân số lượng) để khớp tuyệt đối công thức Backend.
 */
export const computeEffectiveReturnUnitPrice = (line: BackendGoodsReceiptLineDto): number => {
  const rate = Number(line.conversionRate) > 0 ? Number(line.conversionRate) : 1;
  const purchaseUnitCost = Number(line.purchaseUnitCost) || 0;
  if (purchaseUnitCost > 0) {
    return purchaseUnitCost * rate;
  }
  const qty = Number(line.receivedQty) || 0;
  if (qty > 0 && Number(line.lineAmount) > 0) {
    return Number(line.lineAmount) / qty;
  }
  return Math.max(0, Number(line.unitPrice) || 0);
};

/** Tính thành tiền dòng trả làm tròn 2 chữ số lẻ giống hệt Backend Math.Round(..., 2, AwayFromZero). */
export const computeReturnLineAmount = (returnQty: number, effectiveUnitPrice: number): number =>
  Math.round(Math.max(0, returnQty) * Math.max(0, effectiveUnitPrice) * 100) / 100;

/**
 * Gom các dòng chi tiết cùng (Product, Unit, UnitPrice) thành 1 dòng sản phẩm chính,
 * kèm danh sách lô (Mã lô, HSD, SL) ngay bên dưới đối với sản phẩm có quản lý theo lô.
 */
export const groupReceiptLinesForDisplay = (
  lines: BackendGoodsReceiptLineDto[]
): GroupedDetailItemRow[] => {
  const map = new Map<string, GroupedDetailItemRow>();

  for (const line of lines) {
    const isBatchRow = Boolean(line.hasBatches || line.batchCode || line.expiryDate);
    const key = isBatchRow
      ? `${line.productId}::${line.unitId || line.unitName}::${line.unitPrice}`
      : line.id;

    const existing = map.get(key);
    const batchEntry: GroupedDetailBatchRow | null =
      isBatchRow && (line.batchCode || line.expiryDate)
        ? {
            lineId: line.id,
            branchStockId: line.branchStockId,
            batchCode: line.batchCode?.trim() || '—',
            expiryDate: line.expiryDate,
            receivedQty: Number(line.receivedQty) || 0,
          }
        : null;

    if (existing) {
      existing.receivedQty += Number(line.receivedQty) || 0;
      existing.discountAmount += Number(line.discountAmount) || 0;
      existing.lineAmount += Number(line.lineAmount) || 0;
      existing.hasBatches = existing.hasBatches || isBatchRow;
      if (batchEntry) {
        existing.batches.push(batchEntry);
      }
      if (!existing.note && line.note) {
        existing.note = line.note;
      }
    } else {
      map.set(key, {
        key,
        productId: line.productId,
        productCode: line.productCode,
        productName: line.productName,
        unitId: line.unitId,
        unitName: line.unitName,
        conversionRate: Number(line.conversionRate) > 0 ? Number(line.conversionRate) : 1,
        receivedQty: Number(line.receivedQty) || 0,
        unitPrice: Number(line.unitPrice) || 0,
        discountAmount: Number(line.discountAmount) || 0,
        lineAmount: Number(line.lineAmount) || 0,
        hasBatches: isBatchRow,
        batches: batchEntry ? [batchEntry] : [],
        note: line.note,
      });
    }
  }

  return Array.from(map.values());
};
